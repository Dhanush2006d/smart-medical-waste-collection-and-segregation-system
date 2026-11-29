import mongoose from 'mongoose';
import { CollectionRequest, ICollectionRequest, RequestStatus } from '../models/CollectionRequest';
import { Hospital } from '../models/Hospital';
import { WasteRecord } from '../models/WasteRecord';
import { Vehicle } from '../models/Vehicle';
import { Collector } from '../models/Collector';
import { Consignment } from '../models/Consignment';
import { TreatmentFacility } from '../models/TreatmentFacility';
import { TreatmentMethod, TreatmentRecord } from '../models/TreatmentRecord';
import { calculatePriorityScore } from '../algorithms/priorityEngine';
import { evaluateVehicleAssignments } from '../algorithms/vehicleAssignment';
import { appendTrackingEvent, createConsignmentForRequest } from './trackingService';
import { createNotification } from './notificationService';
import { recordAuditLog } from './auditService';
import { AppError } from '../utils/AppError';
import { AuthUserPayload } from '../middleware/auth';
import { emitRealtimeEvent } from '../sockets/socketManager';

/**
 * Strict finite state machine transitions for biomedical waste collection requests.
 * Requests cannot skip mandatory lifecycle stages.
 */
export const ALLOWED_STATUS_TRANSITIONS: Record<RequestStatus, RequestStatus[]> = {
  PENDING: ['APPROVED', 'CANCELLED'],
  APPROVED: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['COLLECTOR_EN_ROUTE', 'CANCELLED'],
  COLLECTOR_EN_ROUTE: ['COLLECTED'],
  COLLECTED: ['IN_TRANSIT'],
  IN_TRANSIT: ['RECEIVED_AT_FACILITY'],
  RECEIVED_AT_FACILITY: ['TREATMENT_IN_PROGRESS'],
  TREATMENT_IN_PROGRESS: ['TREATMENT_COMPLETED'],
  TREATMENT_COMPLETED: ['DISPOSED'],
  DISPOSED: [],
  CANCELLED: []
};

export const assertValidTransition = (from: RequestStatus, to: RequestStatus): void => {
  const allowed = ALLOWED_STATUS_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    throw new AppError(
      `Invalid workflow status transition from ${from} to ${to}`,
      400,
      'INVALID_STATUS_TRANSITION'
    );
  }
};

export const createCollectionRequestWorkflow = async (
  user: AuthUserPayload,
  payload: {
    hospitalId: string;
    wasteRecordIds: string[];
    collectionLocation: string;
    preferredWindowStart: string;
    preferredWindowEnd: string;
    urgency: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    additionalInstructions?: string;
  }
): Promise<ICollectionRequest> => {
  const hospital = await Hospital.findById(payload.hospitalId);
  if (!hospital || !hospital.isActive) {
    throw new AppError('Hospital not found or inactive', 404, 'HOSPITAL_NOT_FOUND');
  }

  const records = await WasteRecord.find({
    _id: { $in: payload.wasteRecordIds },
    hospitalId: hospital._id
  });

  if (records.length !== payload.wasteRecordIds.length || records.length === 0) {
    throw new AppError(
      'One or more waste records do not exist or do not belong to the specified hospital',
      400,
      'INVALID_WASTE_RECORDS'
    );
  }

  const alreadyRequested = records.some((r) => r.collectionStatus !== 'STORED');
  if (alreadyRequested) {
    throw new AppError(
      'One or more selected waste records are already linked to an active or completed collection request',
      409,
      'DUPLICATE_COLLECTION_REQUEST'
    );
  }

  const unverified = records.some((r) => !r.humanVerified);
  if (unverified) {
    throw new AppError(
      'All waste records must have human-verified classification before requesting collection',
      400,
      'CLASSIFICATION_UNVERIFIED'
    );
  }

  const estimatedQuantityKg = Number(
    records.reduce((sum, r) => sum + r.quantityKg, 0).toFixed(2)
  );
  const wasteCategories = Array.from(new Set(records.map((r) => r.wasteColor)));

  const priority = calculatePriorityScore({
    urgency: payload.urgency,
    currentStoredKg: hospital.currentStoredKg,
    storageCapacityKg: hospital.storageCapacityKg,
    requestQuantityKg: estimatedQuantityKg,
    waitingHours: 0.5
  });

  const count = await CollectionRequest.countDocuments();
  const requestCode = `REQ-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;

  const reqDoc = await CollectionRequest.create({
    requestCode,
    hospitalId: hospital._id,
    wasteRecordIds: records.map((r) => r._id),
    wasteCategories,
    estimatedQuantityKg,
    collectionLocation: payload.collectionLocation,
    preferredWindowStart: new Date(payload.preferredWindowStart),
    preferredWindowEnd: new Date(payload.preferredWindowEnd),
    urgency: payload.urgency,
    additionalInstructions: payload.additionalInstructions,
    status: 'PENDING',
    priorityScore: priority.priorityScore,
    priorityLevel: priority.priorityLevel,
    priorityBreakdown: {
      urgencyScore: priority.urgencyScore,
      storageUtilizationScore: priority.storageUtilizationScore,
      quantityScore: priority.quantityScore,
      waitingTimeScore: priority.waitingTimeScore,
      weights: priority.weights,
      reason: priority.reason
    },
    createdBy: new mongoose.Types.ObjectId(user.userId)
  });

  await WasteRecord.updateMany(
    { _id: { $in: records.map((r) => r._id) } },
    { $set: { collectionStatus: 'REQUESTED', collectionRequestId: reqDoc._id } }
  );

  const consignment = await createConsignmentForRequest({
    collectionRequestId: reqDoc._id.toString(),
    hospitalId: hospital._id.toString(),
    wasteCategories,
    hospitalGeneratedKg: estimatedQuantityKg,
    currentStatus: 'PENDING'
  });

  reqDoc.consignmentId = consignment._id;
  await reqDoc.save();

  await appendTrackingEvent({
    consignmentId: consignment._id.toString(),
    trackingId: consignment.trackingId,
    eventType: 'WASTE_GENERATED',
    userId: user.userId,
    organizationId: hospital._id.toString(),
    location: payload.collectionLocation,
    quantityKg: estimatedQuantityKg,
    notes: `${records.length} verified waste records bundled (${wasteCategories.join(', ')})`,
    newStatus: 'STORED'
  });

  await appendTrackingEvent({
    consignmentId: consignment._id.toString(),
    trackingId: consignment.trackingId,
    eventType: 'COLLECTION_REQUESTED',
    userId: user.userId,
    organizationId: hospital._id.toString(),
    location: payload.collectionLocation,
    quantityKg: estimatedQuantityKg,
    notes: priority.reason,
    previousStatus: 'STORED',
    newStatus: 'PENDING'
  });

  await createNotification({
    recipientRole: 'SUPER_ADMIN',
    type: 'NEW_COLLECTION_REQUEST',
    title: `New Collection Request (${requestCode})`,
    message: `${hospital.name} requested pickup of ${estimatedQuantityKg} kg (${priority.priorityLevel} priority).`,
    relatedEntityType: 'CollectionRequest',
    relatedEntityId: reqDoc._id.toString()
  });

  await recordAuditLog({
    actorId: user.userId,
    actorEmail: user.email,
    actorRole: user.role,
    organizationId: hospital._id.toString(),
    action: 'COLLECTION_REQUEST_CREATED',
    resourceType: 'CollectionRequest',
    resourceId: reqDoc._id.toString(),
    details: { requestCode, trackingId: consignment.trackingId, estimatedQuantityKg }
  });

  emitRealtimeEvent('request:updated', reqDoc.toObject());
  return reqDoc;
};

export const approveCollectionRequestWorkflow = async (
  user: AuthUserPayload,
  requestId: string
): Promise<ICollectionRequest> => {
  const reqDoc = await CollectionRequest.findById(requestId);
  if (!reqDoc) throw new AppError('Collection request not found', 404, 'NOT_FOUND');

  assertValidTransition(reqDoc.status, 'APPROVED');

  reqDoc.status = 'APPROVED';
  reqDoc.approvedBy = new mongoose.Types.ObjectId(user.userId);
  reqDoc.approvedAt = new Date();
  await reqDoc.save();

  if (reqDoc.consignmentId) {
    const consignment = await Consignment.findByIdAndUpdate(
      reqDoc.consignmentId,
      { currentStatus: 'APPROVED' },
      { new: true }
    );
    if (consignment) {
      await appendTrackingEvent({
        consignmentId: consignment._id.toString(),
        trackingId: consignment.trackingId,
        eventType: 'REQUEST_APPROVED',
        userId: user.userId,
        notes: 'Collection request approved by Super Admin for dispatch',
        previousStatus: 'PENDING',
        newStatus: 'APPROVED'
      });
    }
  }

  await createNotification({
    organizationId: reqDoc.hospitalId.toString(),
    recipientRole: 'HOSPITAL_ADMIN',
    type: 'REQUEST_APPROVED',
    title: `Request Approved (${reqDoc.requestCode})`,
    message: `Your collection request ${reqDoc.requestCode} has been approved for vehicle assignment.`,
    relatedEntityType: 'CollectionRequest',
    relatedEntityId: reqDoc._id.toString()
  });

  await recordAuditLog({
    actorId: user.userId,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'COLLECTION_REQUEST_APPROVED',
    resourceType: 'CollectionRequest',
    resourceId: reqDoc._id.toString()
  });

  emitRealtimeEvent('request:updated', reqDoc.toObject());
  return reqDoc;
};

export const assignVehicleAndCollectorWorkflow = async (
  user: AuthUserPayload,
  params: {
    requestId: string;
    vehicleId: string;
    collectorId: string;
    treatmentFacilityId?: string;
    overrideReason?: string;
  }
): Promise<ICollectionRequest> => {
  const reqDoc = await CollectionRequest.findById(params.requestId);
  if (!reqDoc) throw new AppError('Collection request not found', 404, 'NOT_FOUND');
  assertValidTransition(reqDoc.status, 'ASSIGNED');

  const [hospital, vehicle, collector] = await Promise.all([
    Hospital.findById(reqDoc.hospitalId),
    Vehicle.findById(params.vehicleId),
    Collector.findById(params.collectorId)
  ]);

  if (!hospital) throw new AppError('Hospital not found', 404, 'NOT_FOUND');
  if (!vehicle) throw new AppError('Vehicle not found', 404, 'NOT_FOUND');
  if (!collector) throw new AppError('Collector not found', 404, 'NOT_FOUND');

  // Strict safety enforcement: never violate vehicle payload capacity or waste compatibility
  if (vehicle.status === 'MAINTENANCE' || vehicle.status === 'UNAVAILABLE') {
    throw new AppError(
      `Vehicle ${vehicle.registrationNumber} is currently ${vehicle.status}`,
      400,
      'VEHICLE_UNAVAILABLE'
    );
  }
  const remainingCap = vehicle.maxPayloadKg - vehicle.currentLoadKg;
  if (remainingCap < reqDoc.estimatedQuantityKg) {
    throw new AppError(
      `Vehicle capacity exceeded: remaining ${remainingCap} kg < required ${reqDoc.estimatedQuantityKg} kg`,
      400,
      'CAPACITY_EXCEEDED'
    );
  }
  const incompatible = reqDoc.wasteCategories.filter(
    (cat) => !vehicle.compatibleCategories.includes(cat)
  );
  if (incompatible.length > 0) {
    throw new AppError(
      `Vehicle ${vehicle.registrationNumber} is incompatible with categories: ${incompatible.join(', ')}`,
      400,
      'INCOMPATIBLE_WASTE_CATEGORY'
    );
  }
  if (collector.availabilityStatus === 'OFF_DUTY') {
    throw new AppError(`Collector ${collector.name} is OFF_DUTY`, 400, 'COLLECTOR_UNAVAILABLE');
  }

  let facilityId = params.treatmentFacilityId;
  if (!facilityId) {
    const defaultFacility = await TreatmentFacility.findOne({ isActive: true });
    if (!defaultFacility) {
      throw new AppError('No active treatment facility registered', 400, 'NO_TREATMENT_FACILITY');
    }
    facilityId = defaultFacility._id.toString();
  }

  // Evaluate recommendations to check if this was an admin override
  const allVehicles = await Vehicle.find().lean();
  const allCollectors = await Collector.find().lean();
  const collectorMap = new Map(allCollectors.map((c) => [c._id.toString(), c]));
  const recs = evaluateVehicleAssignments(
    {
      hospitalLatitude: hospital.latitude,
      hospitalLongitude: hospital.longitude,
      requiredCategories: reqDoc.wasteCategories,
      estimatedQuantityKg: reqDoc.estimatedQuantityKg,
      priorityScore: reqDoc.priorityScore
    },
    allVehicles.map((v) => {
      const col = v.assignedCollectorId ? collectorMap.get(v.assignedCollectorId.toString()) : undefined;
      return {
        id: v._id.toString(),
        registrationNumber: v.registrationNumber,
        vehicleType: v.vehicleType,
        maxPayloadKg: v.maxPayloadKg,
        currentLoadKg: v.currentLoadKg,
        status: v.status,
        compatibleCategories: v.compatibleCategories,
        latitude: v.simulatedCurrentLocation.latitude,
        longitude: v.simulatedCurrentLocation.longitude,
        assignedCollectorId: col?._id.toString(),
        collectorName: col?.name,
        collectorAvailable: col ? col.availabilityStatus !== 'OFF_DUTY' : false
      };
    })
  );

  const topRec = recs.find((r) => r.eligible);
  const isOverride = topRec && topRec.vehicleId !== vehicle._id.toString();

  reqDoc.status = 'ASSIGNED';
  reqDoc.assignedVehicleId = vehicle._id;
  reqDoc.assignedCollectorId = collector._id;
  reqDoc.treatmentFacilityId = new mongoose.Types.ObjectId(facilityId);
  await reqDoc.save();

  vehicle.status = vehicle.status === 'AVAILABLE' ? 'ASSIGNED' : vehicle.status;
  vehicle.currentLoadKg = Number((vehicle.currentLoadKg + reqDoc.estimatedQuantityKg).toFixed(2));
  vehicle.assignedCollectorId = collector._id;
  await vehicle.save();

  collector.assignedVehicleId = vehicle._id;
  collector.availabilityStatus = 'ON_DUTY';
  await collector.save();

  if (reqDoc.consignmentId) {
    const consignment = await Consignment.findByIdAndUpdate(
      reqDoc.consignmentId,
      {
        vehicleId: vehicle._id,
        collectorId: collector._id,
        treatmentFacilityId: new mongoose.Types.ObjectId(facilityId),
        currentStatus: 'ASSIGNED'
      },
      { new: true }
    );
    if (consignment) {
      await appendTrackingEvent({
        consignmentId: consignment._id.toString(),
        trackingId: consignment.trackingId,
        eventType: 'VEHICLE_ASSIGNED',
        userId: user.userId,
        notes: `Vehicle ${vehicle.registrationNumber} assigned.${isOverride && params.overrideReason ? ` Override reason: ${params.overrideReason}` : ''}`,
        previousStatus: 'APPROVED',
        newStatus: 'ASSIGNED'
      });
      await appendTrackingEvent({
        consignmentId: consignment._id.toString(),
        trackingId: consignment.trackingId,
        eventType: 'COLLECTOR_ASSIGNED',
        userId: user.userId,
        notes: `Collection agent ${collector.name} (${collector.employeeCode}) assigned.`,
        previousStatus: 'ASSIGNED',
        newStatus: 'ASSIGNED'
      });
    }
  }

  await Promise.all([
    createNotification({
      recipientUserId: collector.userId.toString(),
      type: 'COLLECTOR_ASSIGNED',
      title: `New Assignment: ${reqDoc.requestCode}`,
      message: `Assigned ${hospital.name} (${reqDoc.estimatedQuantityKg} kg) on vehicle ${vehicle.registrationNumber}.`,
      relatedEntityType: 'CollectionRequest',
      relatedEntityId: reqDoc._id.toString()
    }),
    createNotification({
      organizationId: hospital._id.toString(),
      recipientRole: 'HOSPITAL_ADMIN',
      type: 'VEHICLE_ASSIGNED',
      title: `Vehicle Assigned (${reqDoc.requestCode})`,
      message: `Vehicle ${vehicle.registrationNumber} with collector ${collector.name} assigned.`,
      relatedEntityType: 'CollectionRequest',
      relatedEntityId: reqDoc._id.toString()
    })
  ]);

  await recordAuditLog({
    actorId: user.userId,
    actorEmail: user.email,
    actorRole: user.role,
    action: isOverride ? 'VEHICLE_ASSIGNMENT_OVERRIDE' : 'VEHICLE_ASSIGNED',
    resourceType: 'CollectionRequest',
    resourceId: reqDoc._id.toString(),
    details: {
      vehicleId: vehicle._id.toString(),
      collectorId: collector._id.toString(),
      isOverride,
      overrideReason: params.overrideReason
    }
  });

  emitRealtimeEvent('request:updated', reqDoc.toObject());
  return reqDoc;
};

export const cancelCollectionRequestWorkflow = async (
  user: AuthUserPayload,
  requestId: string,
  reason: string
): Promise<ICollectionRequest> => {
  const reqDoc = await CollectionRequest.findById(requestId);
  if (!reqDoc) throw new AppError('Collection request not found', 404, 'NOT_FOUND');

  if (user.role === 'HOSPITAL_ADMIN' && reqDoc.hospitalId.toString() !== user.organizationId) {
    throw new AppError('Cross-hospital cancellation prohibited', 403, 'CROSS_ORG_FORBIDDEN');
  }
  if (user.role === 'HOSPITAL_ADMIN' && reqDoc.status !== 'PENDING') {
    throw new AppError(
      'Hospital administrators can only cancel PENDING requests before approval',
      403,
      'CANCELLATION_RESTRICTED'
    );
  }

  assertValidTransition(reqDoc.status, 'CANCELLED');
  const prevStatus = reqDoc.status;
  reqDoc.status = 'CANCELLED';
  reqDoc.cancelledBy = new mongoose.Types.ObjectId(user.userId);
  reqDoc.cancellationReason = reason;
  await reqDoc.save();

  // Release waste records back to STORED
  await WasteRecord.updateMany(
    { _id: { $in: reqDoc.wasteRecordIds } },
    { $set: { collectionStatus: 'STORED' }, $unset: { collectionRequestId: '' } }
  );

  // Release vehicle load if assigned
  if (reqDoc.assignedVehicleId) {
    const vehicle = await Vehicle.findById(reqDoc.assignedVehicleId);
    if (vehicle) {
      vehicle.currentLoadKg = Math.max(0, vehicle.currentLoadKg - reqDoc.estimatedQuantityKg);
      if (vehicle.currentLoadKg === 0 && vehicle.status === 'ASSIGNED') {
        vehicle.status = 'AVAILABLE';
      }
      await vehicle.save();
    }
  }

  if (reqDoc.consignmentId) {
    const consignment = await Consignment.findByIdAndUpdate(
      reqDoc.consignmentId,
      { currentStatus: 'CANCELLED' },
      { new: true }
    );
    if (consignment) {
      await appendTrackingEvent({
        consignmentId: consignment._id.toString(),
        trackingId: consignment.trackingId,
        eventType: 'REQUEST_CANCELLED',
        userId: user.userId,
        notes: `Cancelled: ${reason}`,
        previousStatus: prevStatus,
        newStatus: 'CANCELLED'
      });
    }
  }

  await recordAuditLog({
    actorId: user.userId,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'COLLECTION_REQUEST_CANCELLED',
    resourceType: 'CollectionRequest',
    resourceId: reqDoc._id.toString(),
    details: { reason, previousStatus: prevStatus }
  });

  emitRealtimeEvent('request:updated', reqDoc.toObject());
  return reqDoc;
};

export const collectorEnRouteWorkflow = async (
  user: AuthUserPayload,
  requestId: string
): Promise<ICollectionRequest> => {
  const reqDoc = await CollectionRequest.findById(requestId);
  if (!reqDoc) throw new AppError('Collection request not found', 404, 'NOT_FOUND');

  if (user.role === 'COLLECTION_AGENT') {
    const collector = await Collector.findOne({ userId: user.userId });
    if (!collector || reqDoc.assignedCollectorId?.toString() !== collector._id.toString()) {
      throw new AppError('Collector can only act on assigned requests', 403, 'FORBIDDEN');
    }
  }

  assertValidTransition(reqDoc.status, 'COLLECTOR_EN_ROUTE');
  reqDoc.status = 'COLLECTOR_EN_ROUTE';
  await reqDoc.save();

  if (reqDoc.assignedVehicleId) {
    await Vehicle.findByIdAndUpdate(reqDoc.assignedVehicleId, { status: 'ON_ROUTE' });
  }

  if (reqDoc.consignmentId) {
    const consignment = await Consignment.findByIdAndUpdate(
      reqDoc.consignmentId,
      { currentStatus: 'COLLECTOR_EN_ROUTE' },
      { new: true }
    );
    if (consignment) {
      await appendTrackingEvent({
        consignmentId: consignment._id.toString(),
        trackingId: consignment.trackingId,
        eventType: 'COLLECTOR_EN_ROUTE',
        userId: user.userId,
        notes: 'Collection vehicle dispatched and en route to hospital',
        previousStatus: 'ASSIGNED',
        newStatus: 'COLLECTOR_EN_ROUTE'
      });
    }
  }

  await createNotification({
    organizationId: reqDoc.hospitalId.toString(),
    recipientRole: 'HOSPITAL_ADMIN',
    type: 'COLLECTOR_APPROACHING',
    title: `Collector En Route (${reqDoc.requestCode})`,
    message: `Collection agent is en route to pick up ${reqDoc.requestCode}.`,
    relatedEntityType: 'CollectionRequest',
    relatedEntityId: reqDoc._id.toString()
  });

  emitRealtimeEvent('request:updated', reqDoc.toObject());
  return reqDoc;
};

export const confirmCollectionWorkflow = async (
  user: AuthUserPayload,
  params: {
    requestId: string;
    actualCollectedKg: number;
    notes?: string;
    evidenceUrl?: string;
  }
): Promise<ICollectionRequest> => {
  const reqDoc = await CollectionRequest.findById(params.requestId);
  if (!reqDoc) throw new AppError('Collection request not found', 404, 'NOT_FOUND');

  if (user.role === 'COLLECTION_AGENT') {
    const collector = await Collector.findOne({ userId: user.userId });
    if (!collector || reqDoc.assignedCollectorId?.toString() !== collector._id.toString()) {
      throw new AppError('Collector can only confirm assigned requests', 403, 'FORBIDDEN');
    }
  }

  assertValidTransition(reqDoc.status, 'COLLECTED');

  reqDoc.status = 'COLLECTED';
  reqDoc.actualCollectedKg = params.actualCollectedKg;
  await reqDoc.save();

  await WasteRecord.updateMany(
    { _id: { $in: reqDoc.wasteRecordIds } },
    { $set: { collectionStatus: 'COLLECTED' } }
  );

  // Reduce hospital stored waste
  const hospital = await Hospital.findById(reqDoc.hospitalId);
  if (hospital) {
    hospital.currentStoredKg = Math.max(0, hospital.currentStoredKg - reqDoc.estimatedQuantityKg);
    await hospital.save();
  }

  if (reqDoc.consignmentId) {
    const consignment = await Consignment.findById(reqDoc.consignmentId);
    if (consignment) {
      consignment.collectorConfirmedKg = params.actualCollectedKg;
      consignment.currentStatus = 'COLLECTED';
      if (params.evidenceUrl) {
        consignment.evidenceUrls.push(params.evidenceUrl);
      }

      const diff = Math.abs(consignment.hospitalGeneratedKg - params.actualCollectedKg);
      if (diff > Math.max(1, consignment.hospitalGeneratedKg * 0.05)) {
        consignment.discrepancyDetected = true;
        consignment.discrepancyDetails = `Hospital recorded ${consignment.hospitalGeneratedKg} kg vs Collector confirmed ${params.actualCollectedKg} kg (delta ${diff.toFixed(2)} kg).`;
      }
      await consignment.save();

      await appendTrackingEvent({
        consignmentId: consignment._id.toString(),
        trackingId: consignment.trackingId,
        eventType: 'COLLECTION_CONFIRMED',
        userId: user.userId,
        organizationId: hospital?._id.toString(),
        location: reqDoc.collectionLocation,
        quantityKg: params.actualCollectedKg,
        notes: params.notes || `Collected ${params.actualCollectedKg} kg from hospital`,
        evidenceReference: params.evidenceUrl,
        previousStatus: 'COLLECTOR_EN_ROUTE',
        newStatus: 'COLLECTED'
      });

      if (consignment.discrepancyDetected) {
        await appendTrackingEvent({
          consignmentId: consignment._id.toString(),
          trackingId: consignment.trackingId,
          eventType: 'DISCREPANCY_FLAGGED',
          userId: user.userId,
          quantityKg: params.actualCollectedKg,
          notes: consignment.discrepancyDetails,
          previousStatus: 'COLLECTED',
          newStatus: 'COLLECTED'
        });
      }
    }
  }

  await createNotification({
    organizationId: reqDoc.hospitalId.toString(),
    recipientRole: 'HOSPITAL_ADMIN',
    type: 'WASTE_COLLECTED',
    title: `Waste Collected (${reqDoc.requestCode})`,
    message: `Collector confirmed ${params.actualCollectedKg} kg collected.`,
    relatedEntityType: 'CollectionRequest',
    relatedEntityId: reqDoc._id.toString()
  });

  await recordAuditLog({
    actorId: user.userId,
    actorEmail: user.email,
    actorRole: user.role,
    action: 'WASTE_COLLECTION_CONFIRMED',
    resourceType: 'CollectionRequest',
    resourceId: reqDoc._id.toString(),
    details: { actualCollectedKg: params.actualCollectedKg }
  });

  emitRealtimeEvent('request:updated', reqDoc.toObject());
  return reqDoc;
};

export const startTransitWorkflow = async (
  user: AuthUserPayload,
  requestId: string
): Promise<ICollectionRequest> => {
  const reqDoc = await CollectionRequest.findById(requestId);
  if (!reqDoc) throw new AppError('Collection request not found', 404, 'NOT_FOUND');

  if (user.role === 'COLLECTION_AGENT') {
    const collector = await Collector.findOne({ userId: user.userId });
    if (!collector || reqDoc.assignedCollectorId?.toString() !== collector._id.toString()) {
      throw new AppError('Collector can only update assigned requests', 403, 'FORBIDDEN');
    }
  }

  assertValidTransition(reqDoc.status, 'IN_TRANSIT');
  reqDoc.status = 'IN_TRANSIT';
  await reqDoc.save();

  if (reqDoc.consignmentId) {
    const consignment = await Consignment.findByIdAndUpdate(
      reqDoc.consignmentId,
      { currentStatus: 'IN_TRANSIT' },
      { new: true }
    );
    if (consignment) {
      await appendTrackingEvent({
        consignmentId: consignment._id.toString(),
        trackingId: consignment.trackingId,
        eventType: 'TRANSPORTATION_STARTED',
        userId: user.userId,
        notes: 'Consignment in transit to authorized Common Biomedical Waste Treatment Facility (CBWTF)',
        previousStatus: 'COLLECTED',
        newStatus: 'IN_TRANSIT'
      });
    }
  }

  emitRealtimeEvent('request:updated', reqDoc.toObject());
  return reqDoc;
};

export const receiveAtFacilityWorkflow = async (
  user: AuthUserPayload,
  params: {
    consignmentId: string;
    receivedQuantityKg: number;
    discrepancyNote?: string;
    notes?: string;
  }
) => {
  const consignment = await Consignment.findById(params.consignmentId);
  if (!consignment) throw new AppError('Consignment not found', 404, 'NOT_FOUND');

  if (
    user.role === 'TREATMENT_OPERATOR' &&
    user.organizationId &&
    consignment.treatmentFacilityId &&
    consignment.treatmentFacilityId.toString() !== user.organizationId
  ) {
    throw new AppError(
      'Facility operator cannot receive consignments assigned to another facility',
      403,
      'CROSS_FACILITY_FORBIDDEN'
    );
  }

  const reqDoc = await CollectionRequest.findById(consignment.collectionRequestId);
  if (!reqDoc) throw new AppError('Linked collection request not found', 404, 'NOT_FOUND');

  assertValidTransition(reqDoc.status, 'RECEIVED_AT_FACILITY');

  const baseWeight = consignment.collectorConfirmedKg ?? consignment.hospitalGeneratedKg;
  const delta = Math.abs(baseWeight - params.receivedQuantityKg);
  const hasDiscrepancy =
    Boolean(params.discrepancyNote) || delta > Math.max(1, baseWeight * 0.05);

  consignment.facilityReceivedKg = params.receivedQuantityKg;
  consignment.currentStatus = 'RECEIVED_AT_FACILITY';
  if (hasDiscrepancy) {
    consignment.discrepancyDetected = true;
    consignment.discrepancyDetails =
      params.discrepancyNote ||
      `Weight discrepancy at facility: Expected ${baseWeight} kg vs Received ${params.receivedQuantityKg} kg (delta ${delta.toFixed(2)} kg).`;
  }
  await consignment.save();

  reqDoc.status = 'RECEIVED_AT_FACILITY';
  await reqDoc.save();

  // Release vehicle load on handover
  if (reqDoc.assignedVehicleId) {
    const vehicle = await Vehicle.findById(reqDoc.assignedVehicleId);
    if (vehicle) {
      vehicle.currentLoadKg = Math.max(0, vehicle.currentLoadKg - reqDoc.estimatedQuantityKg);
      if (vehicle.currentLoadKg === 0) {
        vehicle.status = 'AVAILABLE';
      }
      await vehicle.save();
    }
  }
  if (reqDoc.assignedCollectorId) {
    await Collector.findByIdAndUpdate(reqDoc.assignedCollectorId, {
      $inc: { completedCollectionsCount: 1 },
      availabilityStatus: 'AVAILABLE'
    });
  }

  const treatmentRecord = await TreatmentRecord.create({
    consignmentId: consignment._id,
    trackingId: consignment.trackingId,
    treatmentFacilityId: consignment.treatmentFacilityId || user.organizationId,
    operatorId: new mongoose.Types.ObjectId(user.userId),
    receivedQuantityKg: params.receivedQuantityKg,
    discrepancyReported: hasDiscrepancy,
    discrepancyNote: consignment.discrepancyDetails,
    status: 'RECEIVED',
    notes: params.notes
  });

  await appendTrackingEvent({
    consignmentId: consignment._id.toString(),
    trackingId: consignment.trackingId,
    eventType: 'TREATMENT_FACILITY_RECEIVED',
    userId: user.userId,
    organizationId: consignment.treatmentFacilityId?.toString(),
    quantityKg: params.receivedQuantityKg,
    notes: params.notes || `Received ${params.receivedQuantityKg} kg at treatment facility`,
    previousStatus: 'IN_TRANSIT',
    newStatus: 'RECEIVED_AT_FACILITY'
  });

  if (hasDiscrepancy) {
    await appendTrackingEvent({
      consignmentId: consignment._id.toString(),
      trackingId: consignment.trackingId,
      eventType: 'DISCREPANCY_FLAGGED',
      userId: user.userId,
      quantityKg: params.receivedQuantityKg,
      notes: consignment.discrepancyDetails,
      previousStatus: 'RECEIVED_AT_FACILITY',
      newStatus: 'RECEIVED_AT_FACILITY'
    });
    await createNotification({
      recipientRole: 'SUPER_ADMIN',
      type: 'DISCREPANCY_DETECTED',
      title: `Quantity Discrepancy (${consignment.trackingId})`,
      message: consignment.discrepancyDetails || 'Weight discrepancy flagged at facility receipt.',
      relatedEntityType: 'Consignment',
      relatedEntityId: consignment._id.toString()
    });
  }

  await createNotification({
    organizationId: consignment.hospitalId.toString(),
    recipientRole: 'HOSPITAL_ADMIN',
    type: 'CONSIGNMENT_RECEIVED',
    title: `Consignment Received (${consignment.trackingId})`,
    message: `Treatment facility confirmed receipt of ${params.receivedQuantityKg} kg.`,
    relatedEntityType: 'Consignment',
    relatedEntityId: consignment._id.toString()
  });

  emitRealtimeEvent('request:updated', reqDoc.toObject());
  return treatmentRecord;
};

export const updateTreatmentLifecycleWorkflow = async (
  user: AuthUserPayload,
  params: {
    treatmentRecordId: string;
    action: 'START_TREATMENT' | 'COMPLETE_TREATMENT' | 'RECORD_DISPOSAL';
    treatmentMethod?: TreatmentMethod;
    disposalMethod?: string;
    disposalLocation?: string;
    batchReference?: string;
    notes?: string;
  }
) => {
  const record = await TreatmentRecord.findById(params.treatmentRecordId);
  if (!record) throw new AppError('Treatment record not found', 404, 'NOT_FOUND');

  if (
    user.role === 'TREATMENT_OPERATOR' &&
    user.organizationId &&
    record.treatmentFacilityId.toString() !== user.organizationId
  ) {
    throw new AppError(
      'Operator cannot modify records belonging to another treatment facility',
      403,
      'CROSS_FACILITY_FORBIDDEN'
    );
  }

  const consignment = await Consignment.findById(record.consignmentId);
  if (!consignment) throw new AppError('Consignment not found', 404, 'NOT_FOUND');
  const reqDoc = await CollectionRequest.findById(consignment.collectionRequestId);
  if (!reqDoc) throw new AppError('Collection request not found', 404, 'NOT_FOUND');

  if (params.action === 'START_TREATMENT') {
    assertValidTransition(reqDoc.status, 'TREATMENT_IN_PROGRESS');
    if (!params.treatmentMethod) {
      throw new AppError('Treatment method is required to start treatment', 400, 'VALIDATION_ERROR');
    }
    record.treatmentMethod = params.treatmentMethod;
    record.treatmentStartTime = new Date();
    record.batchReference = params.batchReference;
    record.status = 'IN_PROGRESS';
    record.notes = params.notes || record.notes;
    await record.save();

    reqDoc.status = 'TREATMENT_IN_PROGRESS';
    consignment.currentStatus = 'TREATMENT_IN_PROGRESS';
    await Promise.all([reqDoc.save(), consignment.save()]);

    await appendTrackingEvent({
      consignmentId: consignment._id.toString(),
      trackingId: consignment.trackingId,
      eventType: 'TREATMENT_STARTED',
      userId: user.userId,
      organizationId: record.treatmentFacilityId.toString(),
      notes: `Treatment started (${params.treatmentMethod})`,
      previousStatus: 'RECEIVED_AT_FACILITY',
      newStatus: 'TREATMENT_IN_PROGRESS'
    });
  } else if (params.action === 'COMPLETE_TREATMENT') {
    assertValidTransition(reqDoc.status, 'TREATMENT_COMPLETED');
    record.treatmentCompletionTime = new Date();
    record.status = 'COMPLETED';
    record.notes = params.notes || record.notes;
    await record.save();

    reqDoc.status = 'TREATMENT_COMPLETED';
    consignment.currentStatus = 'TREATMENT_COMPLETED';
    await Promise.all([reqDoc.save(), consignment.save()]);

    await appendTrackingEvent({
      consignmentId: consignment._id.toString(),
      trackingId: consignment.trackingId,
      eventType: 'TREATMENT_COMPLETED',
      userId: user.userId,
      organizationId: record.treatmentFacilityId.toString(),
      notes: `Treatment completed using ${record.treatmentMethod}`,
      previousStatus: 'TREATMENT_IN_PROGRESS',
      newStatus: 'TREATMENT_COMPLETED'
    });

    await createNotification({
      organizationId: consignment.hospitalId.toString(),
      recipientRole: 'HOSPITAL_ADMIN',
      type: 'TREATMENT_COMPLETED',
      title: `Treatment Completed (${consignment.trackingId})`,
      message: `Consignment ${consignment.trackingId} completed treatment at facility.`,
      relatedEntityType: 'Consignment',
      relatedEntityId: consignment._id.toString()
    });
  } else if (params.action === 'RECORD_DISPOSAL') {
    assertValidTransition(reqDoc.status, 'DISPOSED');
    record.disposalMethod = params.disposalMethod || 'Secured Landfill / Authorized Recycler';
    record.disposalLocation = params.disposalLocation || 'Authorized Disposal Cell';
    record.disposalRecordedAt = new Date();
    record.status = 'DISPOSED';
    record.notes = params.notes || record.notes;
    await record.save();

    reqDoc.status = 'DISPOSED';
    consignment.currentStatus = 'DISPOSED';
    await Promise.all([reqDoc.save(), consignment.save()]);

    await appendTrackingEvent({
      consignmentId: consignment._id.toString(),
      trackingId: consignment.trackingId,
      eventType: 'FINAL_DISPOSAL_RECORDED',
      userId: user.userId,
      organizationId: record.treatmentFacilityId.toString(),
      location: record.disposalLocation,
      notes: `Final disposal recorded (${record.disposalMethod}). Note: Digital record aids traceability and is not a substitute for statutory PCB manifests.`,
      previousStatus: 'TREATMENT_COMPLETED',
      newStatus: 'DISPOSED'
    });
  }

  await recordAuditLog({
    actorId: user.userId,
    actorEmail: user.email,
    actorRole: user.role,
    action: `TREATMENT_${params.action}`,
    resourceType: 'TreatmentRecord',
    resourceId: record._id.toString(),
    details: { trackingId: record.trackingId, status: record.status }
  });

  emitRealtimeEvent('request:updated', reqDoc.toObject());
  return record;
};

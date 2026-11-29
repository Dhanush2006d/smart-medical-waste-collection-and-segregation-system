import { Request, Response, NextFunction } from 'express';
import { CollectionRequest } from '../models/CollectionRequest';
import { Vehicle } from '../models/Vehicle';
import { Collector } from '../models/Collector';
import { Hospital } from '../models/Hospital';
import { resolveHospitalScope } from '../middleware/auth';
import { parsePagination } from '../utils/pagination';
import { AppError } from '../utils/AppError';
import { evaluateVehicleAssignments } from '../algorithms/vehicleAssignment';
import {
  approveCollectionRequestWorkflow,
  assignVehicleAndCollectorWorkflow,
  cancelCollectionRequestWorkflow,
  collectorEnRouteWorkflow,
  confirmCollectionWorkflow,
  createCollectionRequestWorkflow,
  startTransitWorkflow
} from '../services/collectionWorkflowService';

export const listCollectionRequests = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { page, limit, skip, sort } = parsePagination(
      req.query,
      ['priorityScore', 'createdAt', 'estimatedQuantityKg', 'status'],
      'createdAt'
    );
    const filter: Record<string, unknown> = {};

    if (req.user!.role === 'HOSPITAL_ADMIN') {
      filter.hospitalId = resolveHospitalScope(req);
    } else if (req.user!.role === 'COLLECTION_AGENT') {
      const collector = await Collector.findOne({ userId: req.user!.userId }).lean();
      if (!collector) {
        res.json({ success: true, data: { items: [], total: 0, page, limit } });
        return;
      }
      filter.assignedCollectorId = collector._id;
    } else if (req.user!.role === 'TREATMENT_OPERATOR' && req.user!.organizationId) {
      filter.treatmentFacilityId = req.user!.organizationId;
    } else if (req.query.hospitalId) {
      filter.hospitalId = req.query.hospitalId;
    }

    if (req.query.status) filter.status = req.query.status;
    if (req.query.urgency) filter.urgency = req.query.urgency;

    const [items, total] = await Promise.all([
      CollectionRequest.find(filter)
        .populate('hospitalId', 'name registrationId city latitude longitude address')
        .populate('assignedVehicleId', 'registrationNumber vehicleType maxPayloadKg currentLoadKg')
        .populate('assignedCollectorId', 'name employeeCode phone')
        .populate('consignmentId', 'trackingId qrCodeDataUrl currentStatus discrepancyDetected')
        .populate('treatmentFacilityId', 'name authorizationCode')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      CollectionRequest.countDocuments(filter)
    ]);

    res.json({ success: true, data: { items, total, page, limit } });
  } catch (err) {
    next(err);
  }
};

export const createCollectionRequest = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req, req.body.hospitalId);
    if (!hospitalId) throw new AppError('hospitalId is required', 400, 'VALIDATION_ERROR');
    const created = await createCollectionRequestWorkflow(req.user!, {
      ...req.body,
      hospitalId
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
};

export const approveCollectionRequest = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const updated = await approveCollectionRequestWorkflow(req.user!, String(req.params.id));
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

export const getAssignmentRecommendations = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const reqDoc = await CollectionRequest.findById(req.params.id).lean();
    if (!reqDoc) throw new AppError('Collection request not found', 404, 'NOT_FOUND');
    const hospital = await Hospital.findById(reqDoc.hospitalId).lean();
    if (!hospital) throw new AppError('Hospital not found', 404, 'NOT_FOUND');

    const [vehicles, collectors] = await Promise.all([
      Vehicle.find().lean(),
      Collector.find().lean()
    ]);
    const collectorMap = new Map(collectors.map((c) => [c._id.toString(), c]));

    const recommendations = evaluateVehicleAssignments(
      {
        hospitalLatitude: hospital.latitude,
        hospitalLongitude: hospital.longitude,
        requiredCategories: reqDoc.wasteCategories,
        estimatedQuantityKg: reqDoc.estimatedQuantityKg,
        priorityScore: reqDoc.priorityScore
      },
      vehicles.map((v) => {
        const col = v.assignedCollectorId
          ? collectorMap.get(v.assignedCollectorId.toString())
          : undefined;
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

    res.json({ success: true, data: recommendations });
  } catch (err) {
    next(err);
  }
};

export const assignCollectionRequest = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const updated = await assignVehicleAndCollectorWorkflow(req.user!, {
      requestId: String(req.params.id),
      vehicleId: req.body.vehicleId,
      collectorId: req.body.collectorId,
      treatmentFacilityId: req.body.treatmentFacilityId,
      overrideReason: req.body.overrideReason
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

export const cancelCollectionRequest = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const updated = await cancelCollectionRequestWorkflow(
      req.user!,
      String(req.params.id),
      req.body.reason || 'Cancelled by authorized user'
    );
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

export const markCollectorEnRoute = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const updated = await collectorEnRouteWorkflow(req.user!, String(req.params.id));
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

export const confirmWasteCollection = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const actualCollectedKg = Number(req.body.actualCollectedKg);
    if (!Number.isFinite(actualCollectedKg) || actualCollectedKg <= 0) {
      throw new AppError('actualCollectedKg must be a positive number', 400, 'VALIDATION_ERROR');
    }
    const evidenceUrl = req.file ? `/uploads/${req.file.filename}` : req.body.evidenceUrl;
    const updated = await confirmCollectionWorkflow(req.user!, {
      requestId: String(req.params.id),
      actualCollectedKg,
      notes: req.body.notes,
      evidenceUrl
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

export const startTransit = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const updated = await startTransitWorkflow(req.user!, String(req.params.id));
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

export const listVehicles = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const vehicles = await Vehicle.find()
      .populate('assignedCollectorId', 'name employeeCode phone availabilityStatus')
      .lean();
    res.json({ success: true, data: vehicles });
  } catch (err) {
    next(err);
  }
};

export const createVehicle = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const vehicle = await Vehicle.create({
      ...req.body,
      simulatedCurrentLocation: {
        latitude: req.body.depotLocation.latitude,
        longitude: req.body.depotLocation.longitude,
        isSimulated: true,
        updatedAt: new Date()
      }
    });
    res.status(201).json({ success: true, data: vehicle });
  } catch (err) {
    next(err);
  }
};

export const listCollectors = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const collectors = await Collector.find()
      .populate('assignedVehicleId', 'registrationNumber vehicleType status')
      .lean();
    res.json({ success: true, data: collectors });
  } catch (err) {
    next(err);
  }
};

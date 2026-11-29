import { Request, Response, NextFunction } from 'express';
import { Route } from '../models/Route';
import { Vehicle } from '../models/Vehicle';
import { Collector } from '../models/Collector';
import { CollectionRequest } from '../models/CollectionRequest';
import { TreatmentFacility } from '../models/TreatmentFacility';
import { Hospital } from '../models/Hospital';
import { optimizeCollectionRoute, GeoPoint } from '../algorithms/routeOptimizer';
import { AppError } from '../utils/AppError';
import { emitRealtimeEvent } from '../sockets/socketManager';
import { recordAuditLog } from '../services/auditService';

export const listRoutes = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === 'COLLECTION_AGENT') {
      const collector = await Collector.findOne({ userId: req.user!.userId }).lean();
      if (!collector) {
        res.json({ success: true, data: [] });
        return;
      }
      filter.collectorId = collector._id;
    }

    const routes = await Route.find(filter)
      .populate('vehicleId', 'registrationNumber vehicleType maxPayloadKg currentLoadKg simulatedCurrentLocation')
      .populate('collectorId', 'name employeeCode phone')
      .populate('treatmentFacilityId', 'name address latitude longitude')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, data: routes });
  } catch (err) {
    next(err);
  }
};

export const generateOptimizedRoute = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { vehicleId, requestIds, treatmentFacilityId, useOsrm = true } = req.body as {
      vehicleId: string;
      requestIds: string[];
      treatmentFacilityId?: string;
      useOsrm?: boolean;
    };

    const vehicle = await Vehicle.findById(vehicleId);
    if (!vehicle) throw new AppError('Vehicle not found', 404, 'NOT_FOUND');
    if (vehicle.status === 'MAINTENANCE' || vehicle.status === 'UNAVAILABLE') {
      throw new AppError(`Vehicle is ${vehicle.status}`, 400, 'VEHICLE_UNAVAILABLE');
    }

    const collector = vehicle.assignedCollectorId
      ? await Collector.findById(vehicle.assignedCollectorId)
      : await Collector.findOne({ availabilityStatus: { $ne: 'OFF_DUTY' } });
    if (!collector) {
      throw new AppError('No available collector found for vehicle', 400, 'COLLECTOR_UNAVAILABLE');
    }

    const facility = treatmentFacilityId
      ? await TreatmentFacility.findById(treatmentFacilityId)
      : await TreatmentFacility.findOne({ isActive: true });
    if (!facility) {
      throw new AppError('Active treatment facility not found', 404, 'NO_TREATMENT_FACILITY');
    }

    const requests = await CollectionRequest.find({
      _id: { $in: requestIds },
      status: { $in: ['APPROVED', 'ASSIGNED'] }
    });
    if (requests.length === 0) {
      throw new AppError(
        'No eligible APPROVED or ASSIGNED collection requests found',
        400,
        'NO_ELIGIBLE_REQUESTS'
      );
    }

    const hospitals = await Hospital.find({
      _id: { $in: requests.map((r) => r.hospitalId) }
    }).lean();
    const hospitalMap = new Map(hospitals.map((h) => [h._id.toString(), h]));

    // Validate capacity & waste compatibility without sacrificing safety
    const sortedByPriority = [...requests].sort((a, b) => b.priorityScore - a.priorityScore);
    let runningLoad = 0;
    const acceptedStops: GeoPoint[] = [];
    const acceptedRequests: typeof requests = [];
    const unservedRequestIds: string[] = [];

    for (const r of sortedByPriority) {
      const incompatible = r.wasteCategories.some(
        (cat) => !vehicle.compatibleCategories.includes(cat)
      );
      if (incompatible || runningLoad + r.estimatedQuantityKg > vehicle.maxPayloadKg) {
        unservedRequestIds.push(r._id.toString());
        continue;
      }
      const h = hospitalMap.get(r.hospitalId.toString());
      if (!h) continue;
      runningLoad += r.estimatedQuantityKg;
      acceptedRequests.push(r);
      acceptedStops.push({
        id: r._id.toString(),
        label: h.name,
        latitude: h.latitude,
        longitude: h.longitude,
        requestId: r._id.toString(),
        hospitalId: h._id.toString(),
        quantityKg: r.estimatedQuantityKg,
        priorityScore: r.priorityScore
      });
    }

    if (acceptedStops.length === 0) {
      throw new AppError(
        'All selected requests violated vehicle capacity or waste compatibility constraints',
        400,
        'CONSTRAINT_VIOLATION'
      );
    }

    const depotPoint: GeoPoint = {
      id: 'depot',
      label: vehicle.depotLocation.label,
      latitude: vehicle.depotLocation.latitude,
      longitude: vehicle.depotLocation.longitude
    };
    const facilityPoint: GeoPoint = {
      id: facility._id.toString(),
      label: facility.name,
      latitude: facility.latitude,
      longitude: facility.longitude
    };

    const opt = await optimizeCollectionRoute(
      depotPoint,
      acceptedStops,
      facilityPoint,
      useOsrm
    );

    const routeCount = await Route.countDocuments();
    const routeCode = `RT-${new Date().getFullYear()}-${String(routeCount + 1).padStart(4, '0')}`;

    const routeDoc = await Route.create({
      routeCode,
      vehicleId: vehicle._id,
      collectorId: collector._id,
      treatmentFacilityId: facility._id,
      depot: vehicle.depotLocation,
      stops: opt.orderedStops.map((s, idx) => ({
        sequence: idx + 1,
        requestId: s.requestId,
        hospitalId: s.hospitalId,
        hospitalName: s.label,
        latitude: s.latitude,
        longitude: s.longitude,
        expectedQuantityKg: s.quantityKg,
        priorityScore: s.priorityScore,
        status: 'PENDING'
      })),
      totalLoadKg: Number(runningLoad.toFixed(2)),
      originalDistanceKm: opt.originalDistanceKm,
      optimizedDistanceKm: opt.optimizedDistanceKm,
      distanceReductionPct: opt.distanceReductionPct,
      estimatedDurationMin: opt.estimatedDurationMin,
      distanceMethod: opt.distanceMethod,
      geometryCoordinates: opt.geometryCoordinates,
      unservedRequestIds,
      status: 'PLANNED'
    });

    await CollectionRequest.updateMany(
      { _id: { $in: acceptedRequests.map((r) => r._id) } },
      { $set: { assignedRouteId: routeDoc._id } }
    );

    collector.activeRouteId = routeDoc._id;
    await collector.save();

    await recordAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'ROUTE_OPTIMIZED',
      resourceType: 'Route',
      resourceId: routeDoc._id.toString(),
      details: {
        routeCode,
        originalDistanceKm: opt.originalDistanceKm,
        optimizedDistanceKm: opt.optimizedDistanceKm,
        distanceMethod: opt.distanceMethod
      }
    });

    emitRealtimeEvent('route:updated', routeDoc.toObject());
    res.status(201).json({ success: true, data: routeDoc });
  } catch (err) {
    next(err);
  }
};

/**
 * Software-only vehicle movement simulation along an assigned route.
 * Explicitly marks simulated coordinates (no physical GPS claimed).
 */
export const simulateVehicleStep = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const route = await Route.findById(req.params.id);
    if (!route) throw new AppError('Route not found', 404, 'NOT_FOUND');

    const totalSteps = route.stops.length + 1; // stops + final facility
    const nextIdx = Math.min(totalSteps, route.simulatedCurrentStopIndex + 1);
    route.simulatedCurrentStopIndex = nextIdx;
    route.status = nextIdx >= totalSteps ? 'COMPLETED' : 'IN_PROGRESS';

    let targetLat = route.depot.latitude;
    let targetLng = route.depot.longitude;
    let targetLabel = route.depot.label;

    if (nextIdx > 0 && nextIdx <= route.stops.length) {
      const stop = route.stops[nextIdx - 1];
      targetLat = stop.latitude;
      targetLng = stop.longitude;
      targetLabel = stop.hospitalName;
      stop.status = 'ARRIVED';
      stop.arrivedAt = new Date();
    } else if (nextIdx > route.stops.length) {
      const facility = await TreatmentFacility.findById(route.treatmentFacilityId).lean();
      if (facility) {
        targetLat = facility.latitude;
        targetLng = facility.longitude;
        targetLabel = facility.name;
      }
    }

    await route.save();

    const vehicle = await Vehicle.findByIdAndUpdate(
      route.vehicleId,
      {
        status: route.status === 'COMPLETED' ? 'AVAILABLE' : 'ON_ROUTE',
        simulatedCurrentLocation: {
          latitude: targetLat,
          longitude: targetLng,
          isSimulated: true,
          updatedAt: new Date()
        }
      },
      { new: true }
    );

    const payload = {
      routeId: route._id.toString(),
      vehicleId: route.vehicleId.toString(),
      simulatedCurrentStopIndex: nextIdx,
      locationLabel: targetLabel,
      latitude: targetLat,
      longitude: targetLng,
      isSimulated: true
    };
    emitRealtimeEvent('vehicle:simulatedLocation', payload);

    res.json({ success: true, data: { route, vehicle, simulation: payload } });
  } catch (err) {
    next(err);
  }
};

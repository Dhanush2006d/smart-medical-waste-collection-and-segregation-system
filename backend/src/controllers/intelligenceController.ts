import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { WasteRecord } from '../models/WasteRecord';
import { Hospital } from '../models/Hospital';
import { CollectionRequest } from '../models/CollectionRequest';
import { Consignment } from '../models/Consignment';
import { Vehicle } from '../models/Vehicle';
import { Collector } from '../models/Collector';
import { Prediction } from '../models/Prediction';
import { AnomalyAlert } from '../models/AnomalyAlert';
import { forecastWasteGeneration } from '../algorithms/intelligenceEngine';
import { evaluateVehicleAssignments } from '../algorithms/vehicleAssignment';
import { resolveHospitalScope } from '../middleware/auth';
import { AppError } from '../utils/AppError';

export const getWastePredictions = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req, req.query.hospitalId as string | undefined);
    const match: Record<string, unknown> = {};
    let hospitalName = 'All Hospitals (System-wide)';
    if (hospitalId) {
      match.hospitalId = new mongoose.Types.ObjectId(hospitalId);
      const hosp = await Hospital.findById(hospitalId).lean();
      if (hosp) hospitalName = hosp.name;
    }

    const daily = await WasteRecord.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$generatedAt' } },
          actualKg: { $sum: '$quantityKg' }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    const series = daily.map((d) => ({
      date: String(d._id),
      actualKg: Number(Number(d.actualKg).toFixed(2))
    }));

    const forecast = forecastWasteGeneration(series, 7);

    const saved = await Prediction.create({
      hospitalId: hospitalId ? new mongoose.Types.ObjectId(hospitalId) : undefined,
      hospitalName,
      method: 'MOVING_AVERAGE_LINEAR_REGRESSION',
      horizonDays: 7,
      historicalPoints: forecast.historicalPoints,
      predictedPoints: forecast.predictedPoints,
      isEstimate: true
    });

    res.json({
      success: true,
      data: {
        ...saved.toObject(),
        slopePerDay: forecast.slopePerDay,
        movingAverageKg: forecast.movingAverageKg,
        disclaimer:
          'Statistical estimate generated from historical records using 7-day moving average and linear regression. Clearly distinct from actual recorded quantities.'
      }
    });
  } catch (err) {
    next(err);
  }
};

export const listAnomalyAlerts = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.user!.role === 'HOSPITAL_ADMIN') {
      filter.hospitalId = req.user!.organizationId;
    }

    const alerts = await AnomalyAlert.find(filter)
      .populate('hospitalId', 'name registrationId')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ success: true, data: alerts });
  } catch (err) {
    next(err);
  }
};

export const runAnomalyDetectionScan = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const createdAlerts: unknown[] = [];

    // 1. Check weight discrepancies across consignments
    const discrepantConsignments = await Consignment.find({
      discrepancyDetected: true,
      discrepancyReviewed: false
    })
      .populate('hospitalId', 'name')
      .lean();

    for (const c of discrepantConsignments) {
      const exists = await AnomalyAlert.findOne({
        relatedEntityId: c._id,
        alertType: 'WEIGHT_DISCREPANCY',
        status: { $ne: 'RESOLVED' }
      });
      if (!exists) {
        const actual = c.facilityReceivedKg ?? c.collectorConfirmedKg ?? c.hospitalGeneratedKg;
        const alert = await AnomalyAlert.create({
          alertType: 'WEIGHT_DISCREPANCY',
          severity: 'HIGH',
          hospitalId: (c.hospitalId as { _id?: mongoose.Types.ObjectId })?._id || c.hospitalId,
          relatedEntityType: 'Consignment',
          relatedEntityId: c._id,
          summary: `Review requested: Consignment ${c.trackingId} recorded ${c.hospitalGeneratedKg} kg at hospital vs ${actual} kg later in chain.`,
          metricValue: actual,
          baselineValue: c.hospitalGeneratedKg
        });
        createdAlerts.push(alert);
      }
    }

    // 2. Check pending requests older than 12 hours (Collection delay)
    const twelveHoursAgo = new Date(Date.now() - 12 * 3600 * 1000);
    const delayed = await CollectionRequest.find({
      status: { $in: ['PENDING', 'APPROVED'] },
      createdAt: { $lt: twelveHoursAgo }
    })
      .populate('hospitalId', 'name')
      .lean();

    for (const r of delayed) {
      const exists = await AnomalyAlert.findOne({
        relatedEntityId: r._id,
        alertType: 'COLLECTION_DELAY',
        status: { $ne: 'RESOLVED' }
      });
      if (!exists) {
        const waitHours = Number(((Date.now() - r.createdAt.getTime()) / 3600000).toFixed(1));
        const alert = await AnomalyAlert.create({
          alertType: 'COLLECTION_DELAY',
          severity: waitHours > 24 ? 'HIGH' : 'MEDIUM',
          hospitalId: (r.hospitalId as { _id?: mongoose.Types.ObjectId })?._id || r.hospitalId,
          relatedEntityType: 'CollectionRequest',
          relatedEntityId: r._id,
          summary: `Request ${r.requestCode} has been waiting ${waitHours} hours for dispatch.`,
          metricValue: waitHours,
          baselineValue: 12
        });
        createdAlerts.push(alert);
      }
    }

    // 3. Check hospital daily waste spike (> 1.75x hospital mean)
    const hospitals = await Hospital.find({ isActive: true }).lean();
    for (const h of hospitals) {
      const dailyTotals = await WasteRecord.aggregate([
        { $match: { hospitalId: h._id } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$generatedAt' } },
            dayKg: { $sum: '$quantityKg' }
          }
        },
        { $sort: { _id: -1 } },
        { $limit: 14 }
      ]);
      if (dailyTotals.length >= 3) {
        const latest = dailyTotals[0];
        const baseline =
          dailyTotals.slice(1).reduce((s, d) => s + d.dayKg, 0) / (dailyTotals.length - 1);
        if (baseline > 0 && latest.dayKg > baseline * 1.75) {
          const alert = await AnomalyAlert.create({
            alertType: 'QUANTITY_SPIKE',
            severity: 'MEDIUM',
            hospitalId: h._id,
            relatedEntityType: 'Hospital',
            relatedEntityId: h._id,
            summary: `${h.name} logged ${latest.dayKg.toFixed(1)} kg on ${latest._id} vs ${baseline.toFixed(1)} kg baseline average (for review, not an accusation).`,
            metricValue: Number(latest.dayKg.toFixed(2)),
            baselineValue: Number(baseline.toFixed(2))
          });
          createdAlerts.push(alert);
        }
      }
    }

    const allAlerts = await AnomalyAlert.find()
      .populate('hospitalId', 'name')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({
      success: true,
      data: { newlyDetectedCount: createdAlerts.length, alerts: allAlerts }
    });
  } catch (err) {
    next(err);
  }
};

export const reviewAnomalyAlert = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const alert = await AnomalyAlert.findById(req.params.id);
    if (!alert) throw new AppError('Anomaly alert not found', 404, 'NOT_FOUND');

    alert.status = req.body.status || 'ACKNOWLEDGED';
    alert.reviewNote = req.body.reviewNote;
    alert.reviewedBy = new mongoose.Types.ObjectId(req.user!.userId);
    alert.reviewedAt = new Date();
    await alert.save();
    res.json({ success: true, data: alert });
  } catch (err) {
    next(err);
  }
};

export const getCollectionRecommendations = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const [pendingOrApproved, vehicles, collectors, hospitals] = await Promise.all([
      CollectionRequest.find({ status: { $in: ['PENDING', 'APPROVED'] } })
        .populate('hospitalId', 'name latitude longitude storageCapacityKg currentStoredKg')
        .sort({ priorityScore: -1 })
        .limit(10)
        .lean(),
      Vehicle.find().lean(),
      Collector.find().lean(),
      Hospital.find({ isActive: true }).lean()
    ]);

    const collectorMap = new Map(collectors.map((c) => [c._id.toString(), c]));
    const candidateVehicles = vehicles.map((v) => {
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
    });

    const recommendedRequests = pendingOrApproved.map((reqDoc, idx) => {
      const h = reqDoc.hospitalId as unknown as {
        _id: mongoose.Types.ObjectId;
        name: string;
        latitude: number;
        longitude: number;
      };
      const vehRecs = evaluateVehicleAssignments(
        {
          hospitalLatitude: h.latitude,
          hospitalLongitude: h.longitude,
          requiredCategories: reqDoc.wasteCategories,
          estimatedQuantityKg: reqDoc.estimatedQuantityKg,
          priorityScore: reqDoc.priorityScore
        },
        candidateVehicles
      );
      const bestVehicle = vehRecs.find((v) => v.eligible);
      return {
        rank: idx + 1,
        requestId: reqDoc._id.toString(),
        requestCode: reqDoc.requestCode,
        hospitalName: h.name,
        priorityScore: reqDoc.priorityScore,
        priorityLevel: reqDoc.priorityLevel,
        estimatedQuantityKg: reqDoc.estimatedQuantityKg,
        recommendedVehicle: bestVehicle
          ? `${bestVehicle.registrationNumber} (${bestVehicle.collectorName})`
          : 'No immediately eligible vehicle',
        explanation: `${reqDoc.priorityBreakdown?.reason || ''} ${bestVehicle ? bestVehicle.explanation : 'Consider reallocating fleet capacity.'}`
      };
    });

    const nearCapacityHospitals = hospitals
      .map((h) => ({
        hospitalId: h._id.toString(),
        name: h.name,
        utilizationPct: Number(((h.currentStoredKg / Math.max(1, h.storageCapacityKg)) * 100).toFixed(1)),
        currentStoredKg: h.currentStoredKg,
        storageCapacityKg: h.storageCapacityKg
      }))
      .filter((h) => h.utilizationPct >= 65)
      .sort((a, b) => b.utilizationPct - a.utilizationPct);

    res.json({
      success: true,
      data: {
        recommendedServeOrder: recommendedRequests,
        nearCapacityHospitals
      }
    });
  } catch (err) {
    next(err);
  }
};

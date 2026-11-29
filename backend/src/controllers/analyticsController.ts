import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { WasteRecord } from '../models/WasteRecord';
import { CollectionRequest } from '../models/CollectionRequest';
import { Consignment } from '../models/Consignment';
import { Route } from '../models/Route';
import { Vehicle } from '../models/Vehicle';
import { TreatmentRecord } from '../models/TreatmentRecord';
import { Notification } from '../models/Notification';
import { AuditLog } from '../models/AuditLog';
import { resolveHospitalScope } from '../middleware/auth';
import { parsePagination } from '../utils/pagination';

export const getDashboardAnalytics = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req, req.query.hospitalId as string | undefined);
    const wasteMatch: Record<string, unknown> = {};
    const requestMatch: Record<string, unknown> = {};
    const consignmentMatch: Record<string, unknown> = {};

    if (hospitalId) {
      const oid = new mongoose.Types.ObjectId(hospitalId);
      wasteMatch.hospitalId = oid;
      requestMatch.hospitalId = oid;
      consignmentMatch.hospitalId = oid;
    }
    if (req.query.wasteColor) {
      wasteMatch.wasteColor = req.query.wasteColor;
    }
    if (req.query.status) {
      requestMatch.status = req.query.status;
    }
    if (req.query.startDate || req.query.endDate) {
      wasteMatch.generatedAt = {};
      requestMatch.createdAt = {};
      if (req.query.startDate) {
        const s = new Date(String(req.query.startDate));
        (wasteMatch.generatedAt as Record<string, unknown>).$gte = s;
        (requestMatch.createdAt as Record<string, unknown>).$gte = s;
      }
      if (req.query.endDate) {
        const e = new Date(String(req.query.endDate));
        (wasteMatch.generatedAt as Record<string, unknown>).$lte = e;
        (requestMatch.createdAt as Record<string, unknown>).$lte = e;
      }
    }

    const [
      wasteTotals,
      wasteByCategory,
      dailyTrend,
      weeklyTrend,
      monthlyTrend,
      hospitalComparison,
      requestStatusDist,
      routeStats,
      consignmentAgg,
      vehicleUtil,
      treatmentDist
    ] = await Promise.all([
      WasteRecord.aggregate([
        { $match: wasteMatch },
        { $group: { _id: null, totalGeneratedKg: { $sum: '$quantityKg' } } }
      ]),
      WasteRecord.aggregate([
        { $match: wasteMatch },
        { $group: { _id: '$wasteColor', totalKg: { $sum: '$quantityKg' }, count: { $sum: 1 } } }
      ]),
      WasteRecord.aggregate([
        { $match: wasteMatch },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$generatedAt' } },
            totalKg: { $sum: '$quantityKg' }
          }
        },
        { $sort: { _id: 1 } },
        { $limit: 30 }
      ]),
      WasteRecord.aggregate([
        { $match: wasteMatch },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-W%V', date: '$generatedAt' } },
            totalKg: { $sum: '$quantityKg' }
          }
        },
        { $sort: { _id: 1 } },
        { $limit: 12 }
      ]),
      WasteRecord.aggregate([
        { $match: wasteMatch },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$generatedAt' } },
            totalKg: { $sum: '$quantityKg' }
          }
        },
        { $sort: { _id: 1 } },
        { $limit: 12 }
      ]),
      WasteRecord.aggregate([
        { $match: wasteMatch },
        {
          $group: {
            _id: '$hospitalId',
            totalKg: { $sum: '$quantityKg' }
          }
        },
        {
          $lookup: {
            from: 'hospitals',
            localField: '_id',
            foreignField: '_id',
            as: 'hospital'
          }
        },
        { $unwind: '$hospital' },
        {
          $project: {
            hospitalName: '$hospital.name',
            totalKg: { $round: ['$totalKg', 2] }
          }
        },
        { $sort: { totalKg: -1 } },
        { $limit: 10 }
      ]),
      CollectionRequest.aggregate([
        { $match: requestMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } }
      ]),
      Route.aggregate([
        {
          $group: {
            _id: null,
            totalOptimizedKm: { $sum: '$optimizedDistanceKm' },
            totalOriginalKm: { $sum: '$originalDistanceKm' },
            routeCount: { $sum: 1 }
          }
        }
      ]),
      Consignment.aggregate([
        { $match: consignmentMatch },
        {
          $group: {
            _id: null,
            totalCollectedKg: { $sum: { $ifNull: ['$collectorConfirmedKg', 0] } },
            totalReceivedKg: { $sum: { $ifNull: ['$facilityReceivedKg', 0] } },
            discrepancyCount: {
              $sum: { $cond: [{ $eq: ['$discrepancyDetected', true] }, 1, 0] }
            },
            completedTreatments: {
              $sum: {
                $cond: [
                  { $in: ['$currentStatus', ['TREATMENT_COMPLETED', 'DISPOSED']] },
                  1,
                  0
                ]
              }
            },
            totalConsignments: { $sum: 1 }
          }
        }
      ]),
      Vehicle.find()
        .select('registrationNumber maxPayloadKg currentLoadKg status')
        .lean(),
      TreatmentRecord.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 }, totalKg: { $sum: '$receivedQuantityKg' } } }
      ])
    ]);

    const statusMap = new Map<string, number>(
      requestStatusDist.map((s) => [String(s._id), Number(s.count)])
    );
    const pendingRequests =
      (statusMap.get('PENDING') || 0) +
      (statusMap.get('APPROVED') || 0) +
      (statusMap.get('ASSIGNED') || 0);
    const completedCollections =
      (statusMap.get('COLLECTED') || 0) +
      (statusMap.get('IN_TRANSIT') || 0) +
      (statusMap.get('RECEIVED_AT_FACILITY') || 0) +
      (statusMap.get('TREATMENT_IN_PROGRESS') || 0) +
      (statusMap.get('TREATMENT_COMPLETED') || 0) +
      (statusMap.get('DISPOSED') || 0);

    const consStats = consignmentAgg[0] || {
      totalCollectedKg: 0,
      totalReceivedKg: 0,
      discrepancyCount: 0,
      completedTreatments: 0,
      totalConsignments: 0
    };

    const treatmentCompletionRate =
      consStats.totalConsignments > 0
        ? Number(((consStats.completedTreatments / consStats.totalConsignments) * 100).toFixed(1))
        : 0;

    // Average collection turnaround hours from completed requests
    const completedReqs = await CollectionRequest.find({
      ...requestMatch,
      status: { $in: ['COLLECTED', 'IN_TRANSIT', 'RECEIVED_AT_FACILITY', 'TREATMENT_IN_PROGRESS', 'TREATMENT_COMPLETED', 'DISPOSED'] }
    })
      .select('createdAt updatedAt')
      .limit(100)
      .lean();
    const avgCollectionHours =
      completedReqs.length > 0
        ? Number(
            (
              completedReqs.reduce(
                (sum, r) => sum + Math.max(0.5, (r.updatedAt.getTime() - r.createdAt.getTime()) / 3600000),
                0
              ) / completedReqs.length
            ).toFixed(1)
          )
        : 0;

    res.json({
      success: true,
      data: {
        kpis: {
          totalWasteGeneratedKg: Number((wasteTotals[0]?.totalGeneratedKg || 0).toFixed(2)),
          totalWasteCollectedKg: Number((consStats.totalCollectedKg || 0).toFixed(2)),
          totalWasteReceivedKg: Number((consStats.totalReceivedKg || 0).toFixed(2)),
          pendingRequests,
          completedCollections,
          avgCollectionHours,
          totalRouteDistanceKm: Number((routeStats[0]?.totalOptimizedKm || 0).toFixed(2)),
          treatmentCompletionRate,
          quantityDiscrepancies: consStats.discrepancyCount || 0
        },
        charts: {
          wasteByCategory: wasteByCategory.map((c) => ({
            category: c._id,
            totalKg: Number(c.totalKg.toFixed(2)),
            count: c.count
          })),
          dailyTrend: dailyTrend.map((d) => ({ date: d._id, totalKg: Number(d.totalKg.toFixed(2)) })),
          weeklyTrend: weeklyTrend.map((w) => ({ week: w._id, totalKg: Number(w.totalKg.toFixed(2)) })),
          monthlyTrend: monthlyTrend.map((m) => ({ month: m._id, totalKg: Number(m.totalKg.toFixed(2)) })),
          hospitalComparison,
          requestStatusDist: requestStatusDist.map((s) => ({ status: s._id, count: s.count })),
          vehicleUtilization: vehicleUtil.map((v) => ({
            vehicle: v.registrationNumber,
            currentLoadKg: v.currentLoadKg,
            maxPayloadKg: v.maxPayloadKg,
            utilizationPct: Number(((v.currentLoadKg / Math.max(1, v.maxPayloadKg)) * 100).toFixed(1))
          })),
          treatmentStatusDist: treatmentDist.map((t) => ({
            status: t._id,
            count: t.count,
            totalKg: Number(t.totalKg.toFixed(2))
          }))
        }
      }
    });
  } catch (err) {
    next(err);
  }
};

export const exportWasteCsv = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req, req.query.hospitalId as string | undefined);
    const filter: Record<string, unknown> = {};
    if (hospitalId) filter.hospitalId = hospitalId;

    const records = await WasteRecord.find(filter)
      .populate('hospitalId', 'name registrationId')
      .sort({ generatedAt: -1 })
      .limit(1000)
      .lean();

    const header =
      'Hospital,Department,Category,WasteType,QuantityKg,GeneratedAt,StorageLocation,HumanVerified,Status\n';
    const rows = records
      .map((r) => {
        const hospName = (r.hospitalId as { name?: string })?.name || 'Unknown';
        const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        return [
          esc(hospName),
          esc(r.departmentName),
          esc(r.wasteColor),
          esc(r.wasteType),
          r.quantityKg,
          esc(new Date(r.generatedAt).toISOString()),
          esc(r.storageLocation),
          r.humanVerified,
          esc(r.collectionStatus)
        ].join(',');
      })
      .join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="biomedical-waste-report.csv"');
    res.send(header + rows);
  } catch (err) {
    next(err);
  }
};

export const listNotifications = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const orFilters: Record<string, unknown>[] = [
      { recipientUserId: new mongoose.Types.ObjectId(req.user!.userId) },
      { recipientRole: req.user!.role, organizationId: { $exists: false } }
    ];
    if (req.user!.organizationId) {
      orFilters.push({
        recipientRole: req.user!.role,
        organizationId: new mongoose.Types.ObjectId(req.user!.organizationId)
      });
    }

    const items = await Notification.find({ $or: orFilters })
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();

    const userIdStr = req.user!.userId;
    const formatted = items.map((n) => ({
      ...n,
      isRead: (n.readByUserIds || []).some((id) => id.toString() === userIdStr)
    }));

    res.json({ success: true, data: formatted });
  } catch (err) {
    next(err);
  }
};

export const markNotificationRead = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    await Notification.findByIdAndUpdate(req.params.id, {
      $addToSet: { readByUserIds: new mongoose.Types.ObjectId(req.user!.userId) }
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
};

export const listAuditLogs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { page, limit, skip } = parsePagination(req.query, ['createdAt'], 'createdAt');
    const filter: Record<string, unknown> = {};
    if (req.query.action) filter.action = req.query.action;
    if (req.query.resourceType) filter.resourceType = req.query.resourceType;

    const [items, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments(filter)
    ]);

    res.json({ success: true, data: { items, total, page, limit } });
  } catch (err) {
    next(err);
  }
};

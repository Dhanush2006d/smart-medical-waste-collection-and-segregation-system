import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { Consignment } from '../models/Consignment';
import { TrackingEvent } from '../models/TrackingEvent';
import { appendTrackingEvent } from '../services/trackingService';
import { AppError } from '../utils/AppError';
import { resolveHospitalScope } from '../middleware/auth';
import { parsePagination } from '../utils/pagination';
import { recordAuditLog } from '../services/auditService';

export const listConsignments = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { page, limit, skip, sort, search } = parsePagination(
      req.query,
      ['createdAt', 'trackingId', 'currentStatus'],
      'createdAt'
    );
    const filter: Record<string, unknown> = {};

    if (req.user!.role === 'HOSPITAL_ADMIN') {
      filter.hospitalId = resolveHospitalScope(req);
    } else if (req.user!.role === 'TREATMENT_OPERATOR' && req.user!.organizationId) {
      filter.treatmentFacilityId = req.user!.organizationId;
    } else if (req.query.hospitalId) {
      filter.hospitalId = req.query.hospitalId;
    }

    if (req.query.currentStatus) filter.currentStatus = req.query.currentStatus;
    if (req.query.discrepancyDetected === 'true') filter.discrepancyDetected = true;
    if (search) {
      filter.trackingId = { $regex: search, $options: 'i' };
    }

    const [items, total] = await Promise.all([
      Consignment.find(filter)
        .populate('hospitalId', 'name registrationId city')
        .populate('vehicleId', 'registrationNumber')
        .populate('collectorId', 'name employeeCode')
        .populate('treatmentFacilityId', 'name authorizationCode')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      Consignment.countDocuments(filter)
    ]);

    res.json({ success: true, data: { items, total, page, limit } });
  } catch (err) {
    next(err);
  }
};

export const getTrackingTimeline = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const trackingId = String(req.params.trackingId).toUpperCase().trim();
    const consignment = await Consignment.findOne({ trackingId })
      .populate('hospitalId', 'name registrationId address city')
      .populate('vehicleId', 'registrationNumber vehicleType')
      .populate('collectorId', 'name employeeCode phone')
      .populate('treatmentFacilityId', 'name authorizationCode address city')
      .lean();

    if (!consignment) {
      throw new AppError(`Consignment ${trackingId} not found`, 404, 'NOT_FOUND');
    }

    // Enforce hospital isolation for HOSPITAL_ADMIN
    if (
      req.user!.role === 'HOSPITAL_ADMIN' &&
      consignment.hospitalId &&
      (consignment.hospitalId as { _id: mongoose.Types.ObjectId })._id.toString() !==
        req.user!.organizationId
    ) {
      throw new AppError('Cross-hospital consignment access is prohibited', 403, 'CROSS_ORG_FORBIDDEN');
    }

    if (
      req.user!.role === 'TREATMENT_OPERATOR' &&
      req.user!.organizationId &&
      consignment.treatmentFacilityId &&
      (consignment.treatmentFacilityId as { _id: mongoose.Types.ObjectId })._id.toString() !==
        req.user!.organizationId
    ) {
      throw new AppError(
        'Cross-facility consignment access is prohibited',
        403,
        'CROSS_FACILITY_FORBIDDEN'
      );
    }

    const events = await TrackingEvent.find({ consignmentId: consignment._id })
      .populate('userId', 'name role email')
      .sort({ timestamp: 1 })
      .lean();

    res.json({ success: true, data: { consignment, events } });
  } catch (err) {
    next(err);
  }
};

export const reviewDiscrepancy = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const consignment = await Consignment.findById(req.params.id);
    if (!consignment) throw new AppError('Consignment not found', 404, 'NOT_FOUND');

    const { resolutionNote } = req.body as { resolutionNote: string };
    if (!resolutionNote || resolutionNote.trim().length < 5) {
      throw new AppError('A detailed resolutionNote is required', 400, 'VALIDATION_ERROR');
    }

    consignment.discrepancyReviewed = true;
    consignment.discrepancyReviewedBy = new mongoose.Types.ObjectId(req.user!.userId);
    consignment.discrepancyResolutionNote = resolutionNote.trim();
    await consignment.save();

    await appendTrackingEvent({
      consignmentId: consignment._id.toString(),
      trackingId: consignment.trackingId,
      eventType: 'DISCREPANCY_REVIEWED',
      userId: req.user!.userId,
      notes: `Authorized review: ${resolutionNote.trim()}`,
      previousStatus: consignment.currentStatus,
      newStatus: consignment.currentStatus
    });

    await recordAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'DISCREPANCY_REVIEWED',
      resourceType: 'Consignment',
      resourceId: consignment._id.toString(),
      details: { trackingId: consignment.trackingId, resolutionNote }
    });

    res.json({ success: true, data: consignment });
  } catch (err) {
    next(err);
  }
};

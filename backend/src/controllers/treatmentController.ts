import { Request, Response, NextFunction } from 'express';
import { TreatmentFacility } from '../models/TreatmentFacility';
import { TreatmentRecord, TreatmentMethod } from '../models/TreatmentRecord';
import { Consignment } from '../models/Consignment';
import {
  receiveAtFacilityWorkflow,
  updateTreatmentLifecycleWorkflow
} from '../services/collectionWorkflowService';
import { AppError } from '../utils/AppError';

export const listTreatmentFacilities = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const facilities = await TreatmentFacility.find().sort({ name: 1 }).lean();
    res.json({ success: true, data: facilities });
  } catch (err) {
    next(err);
  }
};

export const createTreatmentFacility = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const created = await TreatmentFacility.create(req.body);
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
};

export const listIncomingConsignments = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const filter: Record<string, unknown> = {
      currentStatus: { $in: ['IN_TRANSIT', 'COLLECTED', 'RECEIVED_AT_FACILITY', 'TREATMENT_IN_PROGRESS', 'TREATMENT_COMPLETED', 'DISPOSED'] }
    };
    if (req.user!.role === 'TREATMENT_OPERATOR' && req.user!.organizationId) {
      filter.treatmentFacilityId = req.user!.organizationId;
    }

    const consignments = await Consignment.find(filter)
      .populate('hospitalId', 'name registrationId city')
      .populate('vehicleId', 'registrationNumber')
      .populate('collectorId', 'name employeeCode')
      .populate('treatmentFacilityId', 'name authorizationCode')
      .sort({ updatedAt: -1 })
      .lean();

    res.json({ success: true, data: consignments });
  } catch (err) {
    next(err);
  }
};

export const listTreatmentRecords = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === 'TREATMENT_OPERATOR' && req.user!.organizationId) {
      filter.treatmentFacilityId = req.user!.organizationId;
    } else if (req.query.treatmentFacilityId) {
      filter.treatmentFacilityId = req.query.treatmentFacilityId;
    }
    if (req.query.status) filter.status = req.query.status;

    const records = await TreatmentRecord.find(filter)
      .populate('treatmentFacilityId', 'name authorizationCode city')
      .populate('operatorId', 'name email')
      .populate({
        path: 'consignmentId',
        select: 'trackingId hospitalGeneratedKg collectorConfirmedKg facilityReceivedKg wasteCategories discrepancyDetected hospitalId',
        populate: { path: 'hospitalId', select: 'name registrationId' }
      })
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, data: records });
  } catch (err) {
    next(err);
  }
};

export const confirmReceipt = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const receivedQuantityKg = Number(req.body.receivedQuantityKg);
    if (!Number.isFinite(receivedQuantityKg) || receivedQuantityKg < 0) {
      throw new AppError('receivedQuantityKg must be a valid non-negative number', 400, 'VALIDATION_ERROR');
    }
    const record = await receiveAtFacilityWorkflow(req.user!, {
      consignmentId: req.body.consignmentId,
      receivedQuantityKg,
      discrepancyNote: req.body.discrepancyNote,
      notes: req.body.notes
    });
    res.status(201).json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
};

export const updateTreatmentStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { action, treatmentMethod, disposalMethod, disposalLocation, batchReference, notes } =
      req.body as {
        action: 'START_TREATMENT' | 'COMPLETE_TREATMENT' | 'RECORD_DISPOSAL';
        treatmentMethod?: TreatmentMethod;
        disposalMethod?: string;
        disposalLocation?: string;
        batchReference?: string;
        notes?: string;
      };

    const record = await updateTreatmentLifecycleWorkflow(req.user!, {
      treatmentRecordId: String(req.params.id),
      action,
      treatmentMethod,
      disposalMethod,
      disposalLocation,
      batchReference,
      notes
    });
    res.json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
};

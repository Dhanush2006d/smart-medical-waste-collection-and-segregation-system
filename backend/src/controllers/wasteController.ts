import { Request, Response, NextFunction } from 'express';
import axios from 'axios';
import { WasteCategory } from '../models/WasteCategory';
import { WasteRecord } from '../models/WasteRecord';
import { Hospital } from '../models/Hospital';
import { resolveHospitalScope } from '../middleware/auth';
import {
  classifyByRules,
  classifyExperimentalFallback
} from '../algorithms/classificationEngine';
import { parsePagination } from '../utils/pagination';
import { AppError } from '../utils/AppError';
import { env } from '../config/env';
import { recordAuditLog } from '../services/auditService';

export const listWasteCategories = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const categories = await WasteCategory.find().sort({ color: 1 }).lean();
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
};

export const updateWasteCategory = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const updated = await WasteCategory.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true
    });
    if (!updated) throw new AppError('Waste category not found', 404, 'NOT_FOUND');
    await recordAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'WASTE_CATEGORY_UPDATED',
      resourceType: 'WasteCategory',
      resourceId: updated._id.toString()
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

export const classifyRuleBased = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { wasteType = '', description = '' } = req.body as {
      wasteType?: string;
      description?: string;
    };
    const suggestion = classifyByRules(wasteType, description);
    res.json({ success: true, data: suggestion });
  } catch (err) {
    next(err);
  }
};

export const classifyAiExperimental = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const wasteType = String(req.body.wasteType || '');
    const description = String(req.body.description || '');
    const imageFileName = req.file?.originalname || '';

    // Try optional Python FastAPI AI service first, fallback cleanly to local classifier
    if (env.nodeEnv !== 'test') {
      try {
        const aiResp = await axios.post(
          `${env.aiServiceUrl}/classify`,
          { waste_type: wasteType, description, image_filename: imageFileName },
          { timeout: 2000 }
        );
        if (aiResp.data?.suggestedCategory) {
          res.json({ success: true, data: aiResp.data });
          return;
        }
      } catch {
        // Fallback below when optional Python service is not running
      }
    }

    const fallback = classifyExperimentalFallback(wasteType, description, imageFileName);
    res.json({ success: true, data: fallback });
  } catch (err) {
    next(err);
  }
};

export const listWasteRecords = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req, req.query.hospitalId as string | undefined);
    const { page, limit, skip, sort, search } = parsePagination(
      req.query,
      ['generatedAt', 'quantityKg', 'wasteColor', 'createdAt'],
      'generatedAt'
    );

    const filter: Record<string, unknown> = {};
    if (hospitalId) filter.hospitalId = hospitalId;
    if (req.query.wasteColor) filter.wasteColor = req.query.wasteColor;
    if (req.query.collectionStatus) filter.collectionStatus = req.query.collectionStatus;
    if (req.query.startDate || req.query.endDate) {
      filter.generatedAt = {};
      if (req.query.startDate) {
        (filter.generatedAt as Record<string, unknown>).$gte = new Date(
          String(req.query.startDate)
        );
      }
      if (req.query.endDate) {
        (filter.generatedAt as Record<string, unknown>).$lte = new Date(
          String(req.query.endDate)
        );
      }
    }
    if (search) {
      filter.$or = [
        { wasteType: { $regex: search, $options: 'i' } },
        { departmentName: { $regex: search, $options: 'i' } },
        { storageLocation: { $regex: search, $options: 'i' } }
      ];
    }

    const [items, total] = await Promise.all([
      WasteRecord.find(filter)
        .populate('hospitalId', 'name registrationId')
        .populate('wasteCategoryId', 'name color colorHex')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),
      WasteRecord.countDocuments(filter)
    ]);

    res.json({ success: true, data: { items, total, page, limit } });
  } catch (err) {
    next(err);
  }
};

export const createWasteRecord = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const targetHospitalId = resolveHospitalScope(req, req.body.hospitalId);
    if (!targetHospitalId) {
      throw new AppError('hospitalId is required', 400, 'VALIDATION_ERROR');
    }

    const hospital = await Hospital.findById(targetHospitalId);
    if (!hospital || !hospital.isActive) {
      throw new AppError('Hospital not found or inactive', 404, 'HOSPITAL_NOT_FOUND');
    }

    const category = await WasteCategory.findOne({
      color: req.body.wasteColor,
      enabled: true
    });
    if (!category) {
      throw new AppError(
        `Waste category ${req.body.wasteColor} does not exist or is disabled`,
        400,
        'INVALID_WASTE_CATEGORY'
      );
    }

    const genDate = new Date(req.body.generatedAt);
    if (Number.isNaN(genDate.getTime())) {
      throw new AppError('Invalid generation date', 400, 'INVALID_DATE');
    }

    const record = await WasteRecord.create({
      hospitalId: hospital._id,
      departmentId: req.body.departmentId || undefined,
      departmentName: req.body.departmentName,
      wasteCategoryId: category._id,
      wasteColor: category.color,
      wasteType: req.body.wasteType,
      description: req.body.description,
      quantityKg: req.body.quantityKg,
      generatedAt: genDate,
      storageLocation: req.body.storageLocation,
      notes: req.body.notes,
      classificationSource: req.body.classificationSource,
      aiPredictedCategory: req.body.aiPredictedCategory,
      aiConfidence: req.body.aiConfidence,
      humanVerified: Boolean(req.body.humanVerified),
      verifiedBy: req.body.humanVerified ? req.user!.userId : undefined,
      verifiedAt: req.body.humanVerified ? new Date() : undefined,
      createdBy: req.user!.userId
    });

    hospital.currentStoredKg = Number((hospital.currentStoredKg + record.quantityKg).toFixed(2));
    await hospital.save();

    await recordAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      organizationId: hospital._id.toString(),
      action: 'WASTE_RECORD_CREATED',
      resourceType: 'WasteRecord',
      resourceId: record._id.toString(),
      details: { wasteColor: record.wasteColor, quantityKg: record.quantityKg }
    });

    res.status(201).json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
};

export const getWasteStats = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req, req.query.hospitalId as string | undefined);
    const match: Record<string, unknown> = {};
    if (hospitalId) match.hospitalId = new (require('mongoose').Types.ObjectId)(hospitalId);

    const byCategory = await WasteRecord.aggregate([
      { $match: match },
      {
        $group: {
          _id: '$wasteColor',
          totalKg: { $sum: '$quantityKg' },
          count: { $sum: 1 }
        }
      }
    ]);

    const daily = await WasteRecord.aggregate([
      { $match: match },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$generatedAt' } },
          totalKg: { $sum: '$quantityKg' }
        }
      },
      { $sort: { _id: 1 } },
      { $limit: 30 }
    ]);

    res.json({ success: true, data: { byCategory, daily } });
  } catch (err) {
    next(err);
  }
};

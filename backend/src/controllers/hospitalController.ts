import { Request, Response, NextFunction } from 'express';
import { Hospital } from '../models/Hospital';
import { Department } from '../models/Department';
import { resolveHospitalScope } from '../middleware/auth';
import { parsePagination } from '../utils/pagination';
import { AppError } from '../utils/AppError';
import { recordAuditLog } from '../services/auditService';

export const listHospitals = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { page, limit, skip, sort, search } = parsePagination(
      req.query,
      ['name', 'city', 'verificationStatus', 'storageCapacityKg', 'createdAt'],
      'name'
    );
    const filter: Record<string, unknown> = {};
    const scopedHospitalId = resolveHospitalScope(req, req.query.hospitalId as string | undefined);
    if (scopedHospitalId) filter._id = scopedHospitalId;
    if (req.query.verificationStatus) filter.verificationStatus = req.query.verificationStatus;
    if (req.query.hospitalType) filter.hospitalType = req.query.hospitalType;
    if (req.query.city) filter.city = { $regex: String(req.query.city), $options: 'i' };
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { registrationId: { $regex: search, $options: 'i' } },
        { address: { $regex: search, $options: 'i' } }
      ];
    }

    const [items, total] = await Promise.all([
      Hospital.find(filter).sort(sort).skip(skip).limit(limit).lean(),
      Hospital.countDocuments(filter)
    ]);

    res.json({ success: true, data: { items, total, page, limit } });
  } catch (err) {
    next(err);
  }
};

export const getHospitalById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const scopedId = resolveHospitalScope(req, String(req.params.id));
    const hospital = await Hospital.findById(scopedId || req.params.id).lean();
    if (!hospital) throw new AppError('Hospital not found', 404, 'NOT_FOUND');
    const departments = await Department.find({ hospitalId: hospital._id }).lean();
    res.json({ success: true, data: { ...hospital, departments } });
  } catch (err) {
    next(err);
  }
};

export const createHospital = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const hospital = await Hospital.create(req.body);
    await recordAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'HOSPITAL_CREATED',
      resourceType: 'Hospital',
      resourceId: hospital._id.toString(),
      details: { name: hospital.name, registrationId: hospital.registrationId }
    });
    res.status(201).json({ success: true, data: hospital });
  } catch (err) {
    next(err);
  }
};

export const updateHospital = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const scopedId = resolveHospitalScope(req, String(req.params.id));
    const updated = await Hospital.findByIdAndUpdate(
      scopedId || req.params.id,
      req.body,
      { new: true, runValidators: true }
    );
    if (!updated) throw new AppError('Hospital not found', 404, 'NOT_FOUND');
    await recordAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      organizationId: updated._id.toString(),
      action: 'HOSPITAL_UPDATED',
      resourceType: 'Hospital',
      resourceId: updated._id.toString()
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
};

export const listDepartments = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req, req.query.hospitalId as string | undefined);
    const filter = hospitalId ? { hospitalId } : {};
    const items = await Department.find(filter).populate('hospitalId', 'name').lean();
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
};

export const createDepartment = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const hospitalId = resolveHospitalScope(req, req.body.hospitalId);
    const dept = await Department.create({
      ...req.body,
      hospitalId: hospitalId || req.body.hospitalId
    });
    res.status(201).json({ success: true, data: dept });
  } catch (err) {
    next(err);
  }
};

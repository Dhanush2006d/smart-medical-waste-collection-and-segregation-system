import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import crypto from 'crypto';
import { User } from '../models/User';
import { Collector } from '../models/Collector';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { recordAuditLog } from '../services/auditService';
import { parsePagination } from '../utils/pagination';

export const login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { email, password } = req.body as { email: string; password: string };
    const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+passwordHash');

    if (!user) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }
    if (!user.isActive) {
      throw new AppError('User account is deactivated', 403, 'ACCOUNT_INACTIVE');
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    user.lastLoginAt = new Date();
    await user.save();

    const signOpts: SignOptions = { expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'] };
    const token = jwt.sign(
      {
        sub: user._id.toString(),
        role: user.role,
        organizationId: user.organizationId?.toString()
      },
      env.jwtSecret,
      signOpts
    );

    let collectorProfile = null;
    if (user.role === 'COLLECTION_AGENT') {
      collectorProfile = await Collector.findOne({ userId: user._id }).lean();
    }

    await recordAuditLog({
      actorId: user._id.toString(),
      actorEmail: user.email,
      actorRole: user.role,
      organizationId: user.organizationId?.toString(),
      action: 'USER_LOGIN',
      resourceType: 'User',
      resourceId: user._id.toString(),
      ipAddress: req.ip
    });

    res.json({
      success: true,
      data: {
        token,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
          organizationId: user.organizationId?.toString(),
          organizationType: user.organizationType,
          collectorId: collectorProfile?._id?.toString()
        }
      }
    });
  } catch (err) {
    next(err);
  }
};

export const getMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = await User.findById(req.user!.userId).lean();
    if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');

    let collectorProfile = null;
    if (user.role === 'COLLECTION_AGENT') {
      collectorProfile = await Collector.findOne({ userId: user._id }).lean();
    }

    res.json({
      success: true,
      data: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId?.toString(),
        organizationType: user.organizationType,
        phone: user.phone,
        isActive: user.isActive,
        collectorId: collectorProfile?._id?.toString()
      }
    });
  } catch (err) {
    next(err);
  }
};

export const forgotPassword = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { email } = req.body as { email: string };
    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      // Do not leak user existence
      res.json({
        success: true,
        message: 'If the email exists, a password reset token has been generated.'
      });
      return;
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    user.passwordResetToken = crypto.createHash('sha256').update(rawToken).digest('hex');
    user.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();

    res.json({
      success: true,
      message: 'Password reset initiated.',
      // Safe development fallback when SMTP is not configured
      ...(env.nodeEnv !== 'production' ? { devResetToken: rawToken } : {})
    });
  } catch (err) {
    next(err);
  }
};

export const resetPassword = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { token, newPassword } = req.body as { token: string; newPassword: string };
    const hashed = crypto.createHash('sha256').update(token).digest('hex');
    const user = await User.findOne({
      passwordResetToken: hashed,
      passwordResetExpires: { $gt: new Date() }
    }).select('+passwordResetToken +passwordResetExpires');

    if (!user) {
      throw new AppError('Reset token is invalid or expired', 400, 'INVALID_RESET_TOKEN');
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save();

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (err) {
    next(err);
  }
};

export const listUsers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { page, limit, skip, sort, search } = parsePagination(req.query, ['name', 'email', 'role', 'createdAt']);
    const filter: Record<string, unknown> = {};
    if (req.query.role) filter.role = req.query.role;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } }
      ];
    }
    const [items, total] = await Promise.all([
      User.find(filter).sort(sort).skip(skip).limit(limit).lean(),
      User.countDocuments(filter)
    ]);
    res.json({ success: true, data: { items, total, page, limit } });
  } catch (err) {
    next(err);
  }
};

export const createUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const { name, email, password, role, organizationId, organizationType, phone } = req.body;
    const passwordHash = await bcrypt.hash(password, 10);
    const created = await User.create({
      name,
      email: email.toLowerCase().trim(),
      passwordHash,
      role,
      organizationId,
      organizationType: organizationType || 'SYSTEM',
      phone,
      isActive: true
    });
    res.status(201).json({
      success: true,
      data: {
        id: created._id.toString(),
        name: created.name,
        email: created.email,
        role: created.role,
        organizationId: created.organizationId?.toString(),
        isActive: created.isActive
      }
    });
  } catch (err) {
    next(err);
  }
};

export const toggleUserStatus = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');
    user.isActive = !user.isActive;
    await user.save();
    await recordAuditLog({
      actorId: req.user!.userId,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: user.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      resourceType: 'User',
      resourceId: user._id.toString()
    });
    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
};

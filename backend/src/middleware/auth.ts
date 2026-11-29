import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { User, UserRole } from '../models/User';
import { AppError } from '../utils/AppError';

export interface AuthUserPayload {
  userId: string;
  email: string;
  role: UserRole;
  organizationId?: string;
  organizationType?: string;
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUserPayload;
    }
  }
}

export const authenticate = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError('Authentication token missing', 401, 'UNAUTHORIZED');
    }

    const decoded = jwt.verify(token, env.jwtSecret) as { sub: string };
    const user = await User.findById(decoded.sub).lean();
    if (!user) {
      throw new AppError('Account not found', 401, 'UNAUTHORIZED');
    }
    if (!user.isActive) {
      throw new AppError('Account is deactivated. Contact administrator.', 403, 'ACCOUNT_INACTIVE');
    }

    // Never trust role or organizationId from client headers/body; always load from DB
    req.user = {
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      organizationId: user.organizationId ? user.organizationId.toString() : undefined,
      organizationType: user.organizationType,
      name: user.name
    };
    next();
  } catch (err) {
    if (err instanceof jwt.TokenExpiredError) {
      next(new AppError('Session expired. Please log in again.', 401, 'TOKEN_EXPIRED'));
      return;
    }
    if (err instanceof jwt.JsonWebTokenError) {
      next(new AppError('Invalid authentication token', 401, 'INVALID_TOKEN'));
      return;
    }
    next(err);
  }
};

export const authorize = (...allowedRoles: UserRole[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          `Access denied for role ${req.user.role}`,
          403,
          'FORBIDDEN'
        )
      );
      return;
    }
    next();
  };
};

/**
 * Enforces hospital-level data isolation for HOSPITAL_ADMIN users.
 * SUPER_ADMIN can query any hospitalId; HOSPITAL_ADMIN is strictly bound to their own organizationId.
 */
export const resolveHospitalScope = (
  req: Request,
  requestedHospitalId?: string
): string | undefined => {
  if (!req.user) {
    throw new AppError('Authentication required', 401, 'UNAUTHORIZED');
  }
  if (req.user.role === 'HOSPITAL_ADMIN') {
    if (!req.user.organizationId) {
      throw new AppError('Hospital administrator has no linked hospital', 403, 'FORBIDDEN');
    }
    if (requestedHospitalId && requestedHospitalId !== req.user.organizationId) {
      throw new AppError('Cross-hospital data access is prohibited', 403, 'CROSS_ORG_FORBIDDEN');
    }
    return req.user.organizationId;
  }
  return requestedHospitalId;
};

import mongoose from 'mongoose';
import { AuditLog } from '../models/AuditLog';

export interface AuditInput {
  actorId?: string;
  actorEmail?: string;
  actorRole?: string;
  organizationId?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
}

export const recordAuditLog = async (input: AuditInput): Promise<void> => {
  await AuditLog.create({
    actorId: input.actorId ? new mongoose.Types.ObjectId(input.actorId) : undefined,
    actorEmail: input.actorEmail,
    actorRole: input.actorRole,
    organizationId: input.organizationId
      ? new mongoose.Types.ObjectId(input.organizationId)
      : undefined,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    details: input.details,
    ipAddress: input.ipAddress
  });
};

import mongoose from 'mongoose';
import { Notification, INotification } from '../models/Notification';
import { emitRealtimeEvent } from '../sockets/socketManager';

export interface CreateNotificationInput {
  recipientUserId?: string;
  recipientRole?: string;
  organizationId?: string;
  type: INotification['type'];
  title: string;
  message: string;
  relatedEntityType?: string;
  relatedEntityId?: string;
}

export const createNotification = async (
  input: CreateNotificationInput
): Promise<INotification> => {
  const doc = await Notification.create({
    recipientUserId: input.recipientUserId
      ? new mongoose.Types.ObjectId(input.recipientUserId)
      : undefined,
    recipientRole: input.recipientRole,
    organizationId: input.organizationId
      ? new mongoose.Types.ObjectId(input.organizationId)
      : undefined,
    type: input.type,
    title: input.title,
    message: input.message,
    relatedEntityType: input.relatedEntityType,
    relatedEntityId: input.relatedEntityId
      ? new mongoose.Types.ObjectId(input.relatedEntityId)
      : undefined,
    readByUserIds: []
  });

  const rooms: string[] = [];
  if (input.recipientUserId) rooms.push(`user:${input.recipientUserId}`);
  if (input.recipientRole) rooms.push(`role:${input.recipientRole}`);
  if (input.organizationId) rooms.push(`org:${input.organizationId}`);

  emitRealtimeEvent('notification:new', doc.toObject(), rooms.length > 0 ? rooms : undefined);
  return doc;
};

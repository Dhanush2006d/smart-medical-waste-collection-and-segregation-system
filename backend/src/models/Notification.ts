import mongoose, { Schema, Document } from 'mongoose';

export interface INotification extends Document {
  recipientUserId?: mongoose.Types.ObjectId;
  recipientRole?: string;
  organizationId?: mongoose.Types.ObjectId;
  type:
    | 'NEW_COLLECTION_REQUEST'
    | 'REQUEST_APPROVED'
    | 'VEHICLE_ASSIGNED'
    | 'COLLECTOR_ASSIGNED'
    | 'COLLECTOR_APPROACHING'
    | 'WASTE_COLLECTED'
    | 'CONSIGNMENT_RECEIVED'
    | 'TREATMENT_COMPLETED'
    | 'DISCREPANCY_DETECTED'
    | 'ANOMALY_ALERT';
  title: string;
  message: string;
  relatedEntityType?: string;
  relatedEntityId?: mongoose.Types.ObjectId;
  readByUserIds: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    recipientUserId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    recipientRole: { type: String, index: true },
    organizationId: { type: Schema.Types.ObjectId, index: true },
    type: {
      type: String,
      required: true,
      enum: [
        'NEW_COLLECTION_REQUEST',
        'REQUEST_APPROVED',
        'VEHICLE_ASSIGNED',
        'COLLECTOR_ASSIGNED',
        'COLLECTOR_APPROACHING',
        'WASTE_COLLECTED',
        'CONSIGNMENT_RECEIVED',
        'TREATMENT_COMPLETED',
        'DISCREPANCY_DETECTED',
        'ANOMALY_ALERT'
      ]
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    relatedEntityType: { type: String },
    relatedEntityId: { type: Schema.Types.ObjectId },
    readByUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }]
  },
  { timestamps: true }
);

notificationSchema.index({ recipientUserId: 1, createdAt: -1 });
notificationSchema.index({ recipientRole: 1, organizationId: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);

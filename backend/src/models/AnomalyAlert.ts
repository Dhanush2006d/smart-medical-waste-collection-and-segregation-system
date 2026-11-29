import mongoose, { Schema, Document } from 'mongoose';

export interface IAnomalyAlert extends Document {
  alertType:
    | 'QUANTITY_SPIKE'
    | 'COLLECTION_DELAY'
    | 'WEIGHT_DISCREPANCY'
    | 'CATEGORY_DISTRIBUTION_SHIFT';
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  hospitalId?: mongoose.Types.ObjectId;
  relatedEntityType?: string;
  relatedEntityId?: mongoose.Types.ObjectId;
  summary: string;
  metricValue: number;
  baselineValue: number;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  reviewedBy?: mongoose.Types.ObjectId;
  reviewNote?: string;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const anomalyAlertSchema = new Schema<IAnomalyAlert>(
  {
    alertType: {
      type: String,
      required: true,
      enum: [
        'QUANTITY_SPIKE',
        'COLLECTION_DELAY',
        'WEIGHT_DISCREPANCY',
        'CATEGORY_DISTRIBUTION_SHIFT'
      ],
      index: true
    },
    severity: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'MEDIUM', index: true },
    hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', index: true },
    relatedEntityType: { type: String },
    relatedEntityId: { type: Schema.Types.ObjectId },
    summary: { type: String, required: true },
    metricValue: { type: Number, required: true },
    baselineValue: { type: Number, required: true },
    status: {
      type: String,
      enum: ['OPEN', 'ACKNOWLEDGED', 'RESOLVED'],
      default: 'OPEN',
      index: true
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewNote: { type: String },
    reviewedAt: { type: Date }
  },
  { timestamps: true }
);

export const AnomalyAlert = mongoose.model<IAnomalyAlert>('AnomalyAlert', anomalyAlertSchema);

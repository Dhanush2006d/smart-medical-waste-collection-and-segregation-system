import mongoose, { Schema, Document } from 'mongoose';

export type TreatmentMethod =
  | 'INCINERATION'
  | 'AUTOCLAVING'
  | 'MICROWAVING'
  | 'CHEMICAL_DISINFECTION'
  | 'SHREDDING_AND_RECYCLING'
  | 'DEEP_BURIAL_OR_SECURED_LANDFILL';

export interface ITreatmentRecord extends Document {
  consignmentId: mongoose.Types.ObjectId;
  trackingId: string;
  treatmentFacilityId: mongoose.Types.ObjectId;
  operatorId: mongoose.Types.ObjectId;
  receivedQuantityKg: number;
  discrepancyReported: boolean;
  discrepancyNote?: string;
  treatmentMethod?: TreatmentMethod;
  treatmentStartTime?: Date;
  treatmentCompletionTime?: Date;
  disposalMethod?: string;
  disposalLocation?: string;
  disposalRecordedAt?: Date;
  batchReference?: string;
  status: 'RECEIVED' | 'IN_PROGRESS' | 'COMPLETED' | 'DISPOSED';
  notes?: string;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const treatmentRecordSchema = new Schema<ITreatmentRecord>(
  {
    consignmentId: {
      type: Schema.Types.ObjectId,
      ref: 'Consignment',
      required: true,
      unique: true
    },
    trackingId: { type: String, required: true, index: true },
    treatmentFacilityId: {
      type: Schema.Types.ObjectId,
      ref: 'TreatmentFacility',
      required: true,
      index: true
    },
    operatorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    receivedQuantityKg: { type: Number, required: true, min: 0 },
    discrepancyReported: { type: Boolean, default: false },
    discrepancyNote: { type: String },
    treatmentMethod: {
      type: String,
      enum: [
        'INCINERATION',
        'AUTOCLAVING',
        'MICROWAVING',
        'CHEMICAL_DISINFECTION',
        'SHREDDING_AND_RECYCLING',
        'DEEP_BURIAL_OR_SECURED_LANDFILL'
      ]
    },
    treatmentStartTime: { type: Date },
    treatmentCompletionTime: { type: Date },
    disposalMethod: { type: String },
    disposalLocation: { type: String },
    disposalRecordedAt: { type: Date },
    batchReference: { type: String },
    status: {
      type: String,
      enum: ['RECEIVED', 'IN_PROGRESS', 'COMPLETED', 'DISPOSED'],
      default: 'RECEIVED',
      index: true
    },
    notes: { type: String },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const TreatmentRecord = mongoose.model<ITreatmentRecord>(
  'TreatmentRecord',
  treatmentRecordSchema
);

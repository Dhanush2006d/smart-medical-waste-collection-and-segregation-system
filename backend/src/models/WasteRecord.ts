import mongoose, { Schema, Document } from 'mongoose';
import { WasteColorCode } from './WasteCategory';

export interface IWasteRecord extends Document {
  hospitalId: mongoose.Types.ObjectId;
  departmentId?: mongoose.Types.ObjectId;
  departmentName: string;
  wasteCategoryId: mongoose.Types.ObjectId;
  wasteColor: WasteColorCode;
  wasteType: string;
  description?: string;
  quantityKg: number;
  generatedAt: Date;
  storageLocation: string;
  notes?: string;
  classificationSource: 'RULE_BASED' | 'AI_ASSISTED_EXPERIMENTAL' | 'MANUAL';
  aiPredictedCategory?: WasteColorCode;
  aiConfidence?: number;
  humanVerified: boolean;
  verifiedBy?: mongoose.Types.ObjectId;
  verifiedAt?: Date;
  collectionStatus: 'STORED' | 'REQUESTED' | 'COLLECTED';
  collectionRequestId?: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const wasteRecordSchema = new Schema<IWasteRecord>(
  {
    hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department' },
    departmentName: { type: String, required: true, trim: true },
    wasteCategoryId: { type: Schema.Types.ObjectId, ref: 'WasteCategory', required: true },
    wasteColor: { type: String, required: true, enum: ['YELLOW', 'RED', 'WHITE', 'BLUE'], index: true },
    wasteType: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    quantityKg: {
      type: Number,
      required: true,
      validate: {
        validator: (v: number) => typeof v === 'number' && v > 0,
        message: 'Quantity must be strictly positive (> 0 kg)'
      }
    },
    generatedAt: { type: Date, required: true, index: true },
    storageLocation: { type: String, required: true, trim: true },
    notes: { type: String, trim: true },
    classificationSource: {
      type: String,
      enum: ['RULE_BASED', 'AI_ASSISTED_EXPERIMENTAL', 'MANUAL'],
      default: 'RULE_BASED'
    },
    aiPredictedCategory: { type: String, enum: ['YELLOW', 'RED', 'WHITE', 'BLUE'] },
    aiConfidence: { type: Number, min: 0, max: 1 },
    humanVerified: { type: Boolean, required: true, default: false },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    collectionStatus: {
      type: String,
      enum: ['STORED', 'REQUESTED', 'COLLECTED'],
      default: 'STORED',
      index: true
    },
    collectionRequestId: { type: Schema.Types.ObjectId, ref: 'CollectionRequest' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true }
);

wasteRecordSchema.index({ hospitalId: 1, generatedAt: -1 });
wasteRecordSchema.index({ hospitalId: 1, wasteColor: 1, collectionStatus: 1 });

export const WasteRecord = mongoose.model<IWasteRecord>('WasteRecord', wasteRecordSchema);

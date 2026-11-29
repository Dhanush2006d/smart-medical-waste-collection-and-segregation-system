import mongoose, { Schema, Document } from 'mongoose';
import { WasteColorCode } from './WasteCategory';

export type RequestStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'ASSIGNED'
  | 'COLLECTOR_EN_ROUTE'
  | 'COLLECTED'
  | 'IN_TRANSIT'
  | 'RECEIVED_AT_FACILITY'
  | 'TREATMENT_IN_PROGRESS'
  | 'TREATMENT_COMPLETED'
  | 'DISPOSED'
  | 'CANCELLED';

export type UrgencyLevel = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface ICollectionRequest extends Document {
  requestCode: string;
  hospitalId: mongoose.Types.ObjectId;
  wasteRecordIds: mongoose.Types.ObjectId[];
  wasteCategories: WasteColorCode[];
  estimatedQuantityKg: number;
  actualCollectedKg?: number;
  collectionLocation: string;
  preferredWindowStart: Date;
  preferredWindowEnd: Date;
  urgency: UrgencyLevel;
  additionalInstructions?: string;
  status: RequestStatus;
  priorityScore: number;
  priorityLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  priorityBreakdown: {
    urgencyScore: number;
    storageUtilizationScore: number;
    quantityScore: number;
    waitingTimeScore: number;
    weights: { u: number; s: number; q: number; w: number };
    reason: string;
  };
  assignedVehicleId?: mongoose.Types.ObjectId;
  assignedCollectorId?: mongoose.Types.ObjectId;
  assignedRouteId?: mongoose.Types.ObjectId;
  treatmentFacilityId?: mongoose.Types.ObjectId;
  consignmentId?: mongoose.Types.ObjectId;
  createdBy: mongoose.Types.ObjectId;
  approvedBy?: mongoose.Types.ObjectId;
  approvedAt?: Date;
  cancelledBy?: mongoose.Types.ObjectId;
  cancellationReason?: string;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const collectionRequestSchema = new Schema<ICollectionRequest>(
  {
    requestCode: { type: String, required: true, unique: true },
    hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
    wasteRecordIds: [{ type: Schema.Types.ObjectId, ref: 'WasteRecord', required: true }],
    wasteCategories: [
      { type: String, required: true, enum: ['YELLOW', 'RED', 'WHITE', 'BLUE'] }
    ],
    estimatedQuantityKg: { type: Number, required: true, min: 0.1 },
    actualCollectedKg: { type: Number, min: 0 },
    collectionLocation: { type: String, required: true, trim: true },
    preferredWindowStart: { type: Date, required: true },
    preferredWindowEnd: { type: Date, required: true },
    urgency: {
      type: String,
      required: true,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      default: 'MEDIUM'
    },
    additionalInstructions: { type: String, trim: true },
    status: {
      type: String,
      required: true,
      enum: [
        'PENDING',
        'APPROVED',
        'ASSIGNED',
        'COLLECTOR_EN_ROUTE',
        'COLLECTED',
        'IN_TRANSIT',
        'RECEIVED_AT_FACILITY',
        'TREATMENT_IN_PROGRESS',
        'TREATMENT_COMPLETED',
        'DISPOSED',
        'CANCELLED'
      ],
      default: 'PENDING',
      index: true
    },
    priorityScore: { type: Number, default: 0, index: true },
    priorityLevel: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
      default: 'MEDIUM'
    },
    priorityBreakdown: {
      urgencyScore: { type: Number, default: 0 },
      storageUtilizationScore: { type: Number, default: 0 },
      quantityScore: { type: Number, default: 0 },
      waitingTimeScore: { type: Number, default: 0 },
      weights: {
        u: { type: Number, default: 0.35 },
        s: { type: Number, default: 0.3 },
        q: { type: Number, default: 0.2 },
        w: { type: Number, default: 0.15 }
      },
      reason: { type: String, default: '' }
    },
    assignedVehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle', index: true },
    assignedCollectorId: { type: Schema.Types.ObjectId, ref: 'Collector', index: true },
    assignedRouteId: { type: Schema.Types.ObjectId, ref: 'Route' },
    treatmentFacilityId: { type: Schema.Types.ObjectId, ref: 'TreatmentFacility' },
    consignmentId: { type: Schema.Types.ObjectId, ref: 'Consignment' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    approvedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    cancelledBy: { type: Schema.Types.ObjectId, ref: 'User' },
    cancellationReason: { type: String },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true }
);

collectionRequestSchema.index({ hospitalId: 1, status: 1, createdAt: -1 });

export const CollectionRequest = mongoose.model<ICollectionRequest>(
  'CollectionRequest',
  collectionRequestSchema
);

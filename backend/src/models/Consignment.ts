import mongoose, { Schema, Document } from 'mongoose';
import { WasteColorCode } from './WasteCategory';
import { RequestStatus } from './CollectionRequest';

export interface IConsignment extends Document {
  trackingId: string; // e.g., BMW-2026-00001
  qrCodeDataUrl: string;
  collectionRequestId: mongoose.Types.ObjectId;
  hospitalId: mongoose.Types.ObjectId;
  vehicleId?: mongoose.Types.ObjectId;
  collectorId?: mongoose.Types.ObjectId;
  treatmentFacilityId?: mongoose.Types.ObjectId;
  wasteCategories: WasteColorCode[];
  hospitalGeneratedKg: number;
  collectorConfirmedKg?: number;
  facilityReceivedKg?: number;
  discrepancyDetected: boolean;
  discrepancyDetails?: string;
  discrepancyReviewed: boolean;
  discrepancyReviewedBy?: mongoose.Types.ObjectId;
  discrepancyResolutionNote?: string;
  currentStatus: RequestStatus;
  evidenceUrls: string[];
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const consignmentSchema = new Schema<IConsignment>(
  {
    trackingId: { type: String, required: true, unique: true, index: true },
    qrCodeDataUrl: { type: String, required: true },
    collectionRequestId: {
      type: Schema.Types.ObjectId,
      ref: 'CollectionRequest',
      required: true,
      unique: true
    },
    hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true, index: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle' },
    collectorId: { type: Schema.Types.ObjectId, ref: 'Collector' },
    treatmentFacilityId: { type: Schema.Types.ObjectId, ref: 'TreatmentFacility', index: true },
    wasteCategories: [{ type: String, required: true, enum: ['YELLOW', 'RED', 'WHITE', 'BLUE'] }],
    hospitalGeneratedKg: { type: Number, required: true, min: 0 },
    collectorConfirmedKg: { type: Number, min: 0 },
    facilityReceivedKg: { type: Number, min: 0 },
    discrepancyDetected: { type: Boolean, default: false, index: true },
    discrepancyDetails: { type: String },
    discrepancyReviewed: { type: Boolean, default: false },
    discrepancyReviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    discrepancyResolutionNote: { type: String },
    currentStatus: {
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
      index: true
    },
    evidenceUrls: [{ type: String }],
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const Consignment = mongoose.model<IConsignment>('Consignment', consignmentSchema);

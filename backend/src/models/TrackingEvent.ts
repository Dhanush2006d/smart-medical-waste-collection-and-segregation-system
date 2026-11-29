import mongoose, { Schema, Document } from 'mongoose';

export type TrackingEventType =
  | 'WASTE_GENERATED'
  | 'COLLECTION_REQUESTED'
  | 'REQUEST_APPROVED'
  | 'VEHICLE_ASSIGNED'
  | 'COLLECTOR_ASSIGNED'
  | 'COLLECTOR_EN_ROUTE'
  | 'COLLECTION_CONFIRMED'
  | 'TRANSPORTATION_STARTED'
  | 'TREATMENT_FACILITY_RECEIVED'
  | 'DISCREPANCY_FLAGGED'
  | 'DISCREPANCY_REVIEWED'
  | 'TREATMENT_STARTED'
  | 'TREATMENT_COMPLETED'
  | 'FINAL_DISPOSAL_RECORDED'
  | 'REQUEST_CANCELLED'
  | 'CORRECTION_EVENT';

export interface ITrackingEvent extends Document {
  consignmentId: mongoose.Types.ObjectId;
  trackingId: string;
  eventType: TrackingEventType;
  timestamp: Date;
  userId: mongoose.Types.ObjectId;
  organizationId?: mongoose.Types.ObjectId;
  location?: string;
  latitude?: number;
  longitude?: number;
  isSimulatedLocation?: boolean;
  quantityKg?: number;
  notes?: string;
  evidenceReference?: string;
  previousStatus?: string;
  newStatus: string;
}

const trackingEventSchema = new Schema<ITrackingEvent>(
  {
    consignmentId: {
      type: Schema.Types.ObjectId,
      ref: 'Consignment',
      required: true,
      index: true
    },
    trackingId: { type: String, required: true, index: true },
    eventType: {
      type: String,
      required: true,
      enum: [
        'WASTE_GENERATED',
        'COLLECTION_REQUESTED',
        'REQUEST_APPROVED',
        'VEHICLE_ASSIGNED',
        'COLLECTOR_ASSIGNED',
        'COLLECTOR_EN_ROUTE',
        'COLLECTION_CONFIRMED',
        'TRANSPORTATION_STARTED',
        'TREATMENT_FACILITY_RECEIVED',
        'DISCREPANCY_FLAGGED',
        'DISCREPANCY_REVIEWED',
        'TREATMENT_STARTED',
        'TREATMENT_COMPLETED',
        'FINAL_DISPOSAL_RECORDED',
        'REQUEST_CANCELLED',
        'CORRECTION_EVENT'
      ]
    },
    timestamp: { type: Date, required: true, default: Date.now, immutable: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    organizationId: { type: Schema.Types.ObjectId, immutable: true },
    location: { type: String, trim: true, immutable: true },
    latitude: { type: Number, immutable: true },
    longitude: { type: Number, immutable: true },
    isSimulatedLocation: { type: Boolean, default: false, immutable: true },
    quantityKg: { type: Number, immutable: true },
    notes: { type: String, trim: true, immutable: true },
    evidenceReference: { type: String, immutable: true },
    previousStatus: { type: String, immutable: true },
    newStatus: { type: String, required: true, immutable: true }
  },
  { timestamps: false }
);

trackingEventSchema.index({ consignmentId: 1, timestamp: 1 });

// Enforce append-only semantics: prevent silent updates to existing tracking events
const blockMutation = function (next: (err?: Error) => void) {
  next(new Error('TrackingEvent is append-only and cannot be modified.'));
};

trackingEventSchema.pre('updateOne', blockMutation);
trackingEventSchema.pre('updateMany', blockMutation);
trackingEventSchema.pre('findOneAndUpdate', blockMutation);

export const TrackingEvent = mongoose.model<ITrackingEvent>('TrackingEvent', trackingEventSchema);

import mongoose, { Schema, Document } from 'mongoose';

export interface ITreatmentFacility extends Document {
  name: string;
  authorizationCode: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  latitude: number;
  longitude: number;
  contactPerson: string;
  contactPhone: string;
  contactEmail: string;
  supportedMethods: string[];
  dailyCapacityKg: number;
  isActive: boolean;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const treatmentFacilitySchema = new Schema<ITreatmentFacility>(
  {
    name: { type: String, required: true, trim: true },
    authorizationCode: { type: String, required: true, unique: true, trim: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true, default: 'Chennai' },
    state: { type: String, required: true, trim: true, default: 'Tamil Nadu' },
    pinCode: { type: String, required: true, trim: true },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    contactPerson: { type: String, required: true, trim: true },
    contactPhone: { type: String, required: true, trim: true },
    contactEmail: { type: String, required: true, trim: true, lowercase: true },
    supportedMethods: [{ type: String, required: true }],
    dailyCapacityKg: { type: Number, required: true, min: 10 },
    isActive: { type: Boolean, default: true },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const TreatmentFacility = mongoose.model<ITreatmentFacility>(
  'TreatmentFacility',
  treatmentFacilitySchema
);

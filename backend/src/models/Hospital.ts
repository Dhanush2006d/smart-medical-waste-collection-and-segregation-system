import mongoose, { Schema, Document } from 'mongoose';

export interface IHospital extends Document {
  name: string;
  registrationId: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  latitude: number;
  longitude: number;
  contactPerson: string;
  contactPhone: string;
  contactEmail: string;
  hospitalType: 'MULTI_SPECIALTY' | 'GENERAL' | 'CLINIC' | 'DIAGNOSTIC' | 'TEACHING';
  storageCapacityKg: number;
  currentStoredKg: number;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'SUSPENDED';
  isDemoData: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const hospitalSchema = new Schema<IHospital>(
  {
    name: { type: String, required: true, trim: true },
    registrationId: { type: String, required: true, unique: true, trim: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true, default: 'Chennai' },
    state: { type: String, required: true, trim: true, default: 'Tamil Nadu' },
    pinCode: { type: String, required: true, trim: true },
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    contactPerson: { type: String, required: true, trim: true },
    contactPhone: { type: String, required: true, trim: true },
    contactEmail: { type: String, required: true, trim: true, lowercase: true },
    hospitalType: {
      type: String,
      required: true,
      enum: ['MULTI_SPECIALTY', 'GENERAL', 'CLINIC', 'DIAGNOSTIC', 'TEACHING'],
      default: 'GENERAL'
    },
    storageCapacityKg: { type: Number, required: true, min: 1 },
    currentStoredKg: { type: Number, default: 0, min: 0 },
    verificationStatus: {
      type: String,
      enum: ['PENDING', 'VERIFIED', 'SUSPENDED'],
      default: 'PENDING',
      index: true
    },
    isDemoData: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true, index: true }
  },
  { timestamps: true }
);

hospitalSchema.index({ city: 1, verificationStatus: 1 });

export const Hospital = mongoose.model<IHospital>('Hospital', hospitalSchema);

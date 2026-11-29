import mongoose, { Schema, Document } from 'mongoose';

export interface ICollector extends Document {
  userId: mongoose.Types.ObjectId;
  employeeCode: string;
  name: string;
  phone: string;
  licenseNumber: string;
  availabilityStatus: 'AVAILABLE' | 'ON_DUTY' | 'OFF_DUTY';
  assignedVehicleId?: mongoose.Types.ObjectId;
  activeRouteId?: mongoose.Types.ObjectId;
  completedCollectionsCount: number;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const collectorSchema = new Schema<ICollector>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    employeeCode: { type: String, required: true, unique: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    licenseNumber: { type: String, required: true, trim: true },
    availabilityStatus: {
      type: String,
      enum: ['AVAILABLE', 'ON_DUTY', 'OFF_DUTY'],
      default: 'AVAILABLE',
      index: true
    },
    assignedVehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle' },
    activeRouteId: { type: Schema.Types.ObjectId, ref: 'Route' },
    completedCollectionsCount: { type: Number, default: 0, min: 0 },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const Collector = mongoose.model<ICollector>('Collector', collectorSchema);

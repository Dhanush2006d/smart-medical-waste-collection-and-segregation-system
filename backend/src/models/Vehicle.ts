import mongoose, { Schema, Document } from 'mongoose';
import { WasteColorCode } from './WasteCategory';

export type VehicleStatus =
  | 'AVAILABLE'
  | 'ASSIGNED'
  | 'ON_ROUTE'
  | 'MAINTENANCE'
  | 'UNAVAILABLE';

export interface IVehicle extends Document {
  registrationNumber: string;
  vehicleType: string;
  maxPayloadKg: number;
  currentLoadKg: number;
  status: VehicleStatus;
  assignedCollectorId?: mongoose.Types.ObjectId;
  compatibleCategories: WasteColorCode[];
  depotLocation: {
    label: string;
    latitude: number;
    longitude: number;
  };
  simulatedCurrentLocation: {
    latitude: number;
    longitude: number;
    isSimulated: boolean;
    updatedAt: Date;
  };
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const vehicleSchema = new Schema<IVehicle>(
  {
    registrationNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    vehicleType: { type: String, required: true, trim: true },
    maxPayloadKg: { type: Number, required: true, min: 50 },
    currentLoadKg: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['AVAILABLE', 'ASSIGNED', 'ON_ROUTE', 'MAINTENANCE', 'UNAVAILABLE'],
      default: 'AVAILABLE',
      index: true
    },
    assignedCollectorId: { type: Schema.Types.ObjectId, ref: 'Collector' },
    compatibleCategories: [
      { type: String, required: true, enum: ['YELLOW', 'RED', 'WHITE', 'BLUE'] }
    ],
    depotLocation: {
      label: { type: String, required: true },
      latitude: { type: Number, required: true },
      longitude: { type: Number, required: true }
    },
    simulatedCurrentLocation: {
      latitude: { type: Number, required: true },
      longitude: { type: Number, required: true },
      isSimulated: { type: Boolean, default: true },
      updatedAt: { type: Date, default: Date.now }
    },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const Vehicle = mongoose.model<IVehicle>('Vehicle', vehicleSchema);

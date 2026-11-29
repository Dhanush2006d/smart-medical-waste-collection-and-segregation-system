import mongoose, { Schema, Document } from 'mongoose';

export interface IRouteStop {
  sequence: number;
  requestId: mongoose.Types.ObjectId;
  hospitalId: mongoose.Types.ObjectId;
  hospitalName: string;
  latitude: number;
  longitude: number;
  expectedQuantityKg: number;
  priorityScore: number;
  status: 'PENDING' | 'EN_ROUTE' | 'ARRIVED' | 'COLLECTED' | 'SKIPPED';
  arrivedAt?: Date;
  completedAt?: Date;
}

export interface IRoute extends Document {
  routeCode: string;
  vehicleId: mongoose.Types.ObjectId;
  collectorId: mongoose.Types.ObjectId;
  treatmentFacilityId: mongoose.Types.ObjectId;
  depot: {
    label: string;
    latitude: number;
    longitude: number;
  };
  stops: IRouteStop[];
  totalLoadKg: number;
  originalDistanceKm: number;
  optimizedDistanceKm: number;
  distanceReductionPct: number;
  estimatedDurationMin: number | null;
  distanceMethod: 'OSRM_ROAD_NETWORK' | 'HAVERSINE_FALLBACK';
  geometryCoordinates: [number, number][]; // [lat, lng]
  unservedRequestIds: mongoose.Types.ObjectId[];
  status: 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  simulatedCurrentStopIndex: number;
  isDemoData: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const routeStopSchema = new Schema<IRouteStop>(
  {
    sequence: { type: Number, required: true },
    requestId: { type: Schema.Types.ObjectId, ref: 'CollectionRequest', required: true },
    hospitalId: { type: Schema.Types.ObjectId, ref: 'Hospital', required: true },
    hospitalName: { type: String, required: true },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    expectedQuantityKg: { type: Number, required: true },
    priorityScore: { type: Number, required: true },
    status: {
      type: String,
      enum: ['PENDING', 'EN_ROUTE', 'ARRIVED', 'COLLECTED', 'SKIPPED'],
      default: 'PENDING'
    },
    arrivedAt: { type: Date },
    completedAt: { type: Date }
  },
  { _id: false }
);

const routeSchema = new Schema<IRoute>(
  {
    routeCode: { type: String, required: true, unique: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle', required: true, index: true },
    collectorId: { type: Schema.Types.ObjectId, ref: 'Collector', required: true, index: true },
    treatmentFacilityId: { type: Schema.Types.ObjectId, ref: 'TreatmentFacility', required: true },
    depot: {
      label: { type: String, required: true },
      latitude: { type: Number, required: true },
      longitude: { type: Number, required: true }
    },
    stops: [routeStopSchema],
    totalLoadKg: { type: Number, required: true, min: 0 },
    originalDistanceKm: { type: Number, required: true, min: 0 },
    optimizedDistanceKm: { type: Number, required: true, min: 0 },
    distanceReductionPct: { type: Number, required: true },
    estimatedDurationMin: { type: Number, default: null },
    distanceMethod: {
      type: String,
      enum: ['OSRM_ROAD_NETWORK', 'HAVERSINE_FALLBACK'],
      required: true
    },
    geometryCoordinates: [[Number]],
    unservedRequestIds: [{ type: Schema.Types.ObjectId, ref: 'CollectionRequest' }],
    status: {
      type: String,
      enum: ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
      default: 'PLANNED',
      index: true
    },
    simulatedCurrentStopIndex: { type: Number, default: 0 },
    isDemoData: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const Route = mongoose.model<IRoute>('Route', routeSchema);

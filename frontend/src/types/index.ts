export type UserRole =
  | 'SUPER_ADMIN'
  | 'HOSPITAL_ADMIN'
  | 'COLLECTION_AGENT'
  | 'TREATMENT_OPERATOR';

export type WasteColorCode = 'YELLOW' | 'RED' | 'WHITE' | 'BLUE';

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

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organizationId?: string;
  organizationType?: string;
  collectorId?: string;
}

export interface Hospital {
  _id: string;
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
  hospitalType: string;
  storageCapacityKg: number;
  currentStoredKg: number;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'SUSPENDED';
  isDemoData: boolean;
}

export interface WasteCategory {
  _id: string;
  name: string;
  color: WasteColorCode;
  colorHex: string;
  regulatorySchedule: string;
  description: string;
  acceptedWasteTypes: string[];
  segregationInstructions: string;
  handlingRequirements: string;
  treatmentOptions: string[];
  enabled: boolean;
}

export interface WasteRecord {
  _id: string;
  hospitalId: Hospital | string;
  departmentName: string;
  wasteColor: WasteColorCode;
  wasteType: string;
  description?: string;
  quantityKg: number;
  generatedAt: string;
  storageLocation: string;
  notes?: string;
  classificationSource: string;
  humanVerified: boolean;
  collectionStatus: 'STORED' | 'REQUESTED' | 'COLLECTED';
}

export interface CollectionRequest {
  _id: string;
  requestCode: string;
  hospitalId: Hospital;
  wasteCategories: WasteColorCode[];
  estimatedQuantityKg: number;
  actualCollectedKg?: number;
  collectionLocation: string;
  preferredWindowStart: string;
  preferredWindowEnd: string;
  urgency: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  additionalInstructions?: string;
  status: RequestStatus;
  priorityScore: number;
  priorityLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  priorityBreakdown: {
    urgencyScore: number;
    storageUtilizationScore: number;
    quantityScore: number;
    waitingTimeScore: number;
    reason: string;
  };
  assignedVehicleId?: {
    _id: string;
    registrationNumber: string;
    vehicleType: string;
  };
  assignedCollectorId?: {
    _id: string;
    name: string;
    employeeCode: string;
    phone: string;
  };
  consignmentId?: {
    _id: string;
    trackingId: string;
    qrCodeDataUrl: string;
    currentStatus: RequestStatus;
    discrepancyDetected: boolean;
  };
  createdAt: string;
}

export interface Vehicle {
  _id: string;
  registrationNumber: string;
  vehicleType: string;
  maxPayloadKg: number;
  currentLoadKg: number;
  status: string;
  compatibleCategories: WasteColorCode[];
  assignedCollectorId?: {
    _id: string;
    name: string;
    employeeCode: string;
    availabilityStatus: string;
  };
  depotLocation: {
    label: string;
    latitude: number;
    longitude: number;
  };
  simulatedCurrentLocation: {
    latitude: number;
    longitude: number;
    isSimulated: boolean;
    updatedAt: string;
  };
}

export interface RouteStop {
  sequence: number;
  requestId: string;
  hospitalId: string;
  hospitalName: string;
  latitude: number;
  longitude: number;
  expectedQuantityKg: number;
  priorityScore: number;
  status: string;
}

export interface OptimizedRoute {
  _id: string;
  routeCode: string;
  vehicleId: Vehicle;
  collectorId: { _id: string; name: string; employeeCode: string; phone: string };
  treatmentFacilityId: {
    _id: string;
    name: string;
    address: string;
    latitude: number;
    longitude: number;
  };
  depot: { label: string; latitude: number; longitude: number };
  stops: RouteStop[];
  totalLoadKg: number;
  originalDistanceKm: number;
  optimizedDistanceKm: number;
  distanceReductionPct: number;
  estimatedDurationMin: number | null;
  distanceMethod: 'OSRM_ROAD_NETWORK' | 'HAVERSINE_FALLBACK';
  geometryCoordinates: [number, number][];
  unservedRequestIds: string[];
  status: string;
  simulatedCurrentStopIndex: number;
}

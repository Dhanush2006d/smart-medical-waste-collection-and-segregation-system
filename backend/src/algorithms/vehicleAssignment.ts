import { WasteColorCode } from '../models/WasteCategory';
import { haversineDistanceKm } from './routeOptimizer';

export interface CandidateVehicle {
  id: string;
  registrationNumber: string;
  vehicleType: string;
  maxPayloadKg: number;
  currentLoadKg: number;
  status: string;
  compatibleCategories: WasteColorCode[];
  latitude: number;
  longitude: number;
  assignedCollectorId?: string;
  collectorName?: string;
  collectorAvailable?: boolean;
}

export interface AssignmentRequestContext {
  hospitalLatitude: number;
  hospitalLongitude: number;
  requiredCategories: WasteColorCode[];
  estimatedQuantityKg: number;
  priorityScore: number;
}

export interface VehicleRecommendation {
  vehicleId: string;
  registrationNumber: string;
  collectorId?: string;
  collectorName?: string;
  eligible: boolean;
  rejectionReasons: string[];
  score: number;
  remainingCapacityKg: number;
  distanceFromVehicleKm: number;
  explanation: string;
}

export const evaluateVehicleAssignments = (
  request: AssignmentRequestContext,
  vehicles: CandidateVehicle[]
): VehicleRecommendation[] => {
  const results = vehicles.map((v) => {
    const rejectionReasons: string[] = [];
    const remainingCapacityKg = Math.max(0, v.maxPayloadKg - v.currentLoadKg);

    if (v.status !== 'AVAILABLE' && v.status !== 'ASSIGNED') {
      rejectionReasons.push(`Vehicle status is ${v.status}`);
    }
    if (remainingCapacityKg < request.estimatedQuantityKg) {
      rejectionReasons.push(
        `Insufficient remaining capacity (${remainingCapacityKg.toFixed(1)} kg < ${request.estimatedQuantityKg} kg)`
      );
    }

    const incompatible = request.requiredCategories.filter(
      (cat) => !v.compatibleCategories.includes(cat)
    );
    if (incompatible.length > 0) {
      rejectionReasons.push(`Incompatible with waste categories: ${incompatible.join(', ')}`);
    }

    if (!v.assignedCollectorId || !v.collectorAvailable) {
      rejectionReasons.push('No available collector assigned to vehicle');
    }

    const distanceFromVehicleKm = haversineDistanceKm(
      v.latitude,
      v.longitude,
      request.hospitalLatitude,
      request.hospitalLongitude
    );

    const eligible = rejectionReasons.length === 0;
    let score = 0;

    if (eligible) {
      const distanceScore = Math.max(0, 100 - distanceFromVehicleKm * 3);
      const capacityFit =
        remainingCapacityKg > 0
          ? Math.min(100, (request.estimatedQuantityKg / remainingCapacityKg) * 100 + 30)
          : 0;
      const priorityFactor = request.priorityScore * 0.2;
      score = Number((0.55 * distanceScore + 0.25 * capacityFit + priorityFactor).toFixed(2));
    }

    const explanation = eligible
      ? `Eligible: ${remainingCapacityKg.toFixed(1)} kg free capacity, supports ${request.requiredCategories.join('/')}, ${distanceFromVehicleKm.toFixed(1)} km away.`
      : `Ineligible: ${rejectionReasons.join('; ')}`;

    return {
      vehicleId: v.id,
      registrationNumber: v.registrationNumber,
      collectorId: v.assignedCollectorId,
      collectorName: v.collectorName,
      eligible,
      rejectionReasons,
      score,
      remainingCapacityKg,
      distanceFromVehicleKm,
      explanation
    };
  });

  return results.sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    return b.score - a.score;
  });
};

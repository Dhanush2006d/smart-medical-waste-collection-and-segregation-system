import { UrgencyLevel } from '../models/CollectionRequest';

export interface PriorityWeights {
  u: number; // Urgency
  s: number; // Storage capacity utilization
  q: number; // Quantity
  w: number; // Waiting time
}

export const DEFAULT_PRIORITY_WEIGHTS: PriorityWeights = {
  u: 0.35,
  s: 0.3,
  q: 0.2,
  w: 0.15
};

export interface PriorityInput {
  urgency: UrgencyLevel;
  currentStoredKg: number;
  storageCapacityKg: number;
  requestQuantityKg: number;
  waitingHours: number;
  maxReferenceQuantityKg?: number;
  maxReferenceWaitHours?: number;
  weights?: PriorityWeights;
}

export interface PriorityResult {
  priorityScore: number;
  priorityLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  urgencyScore: number;
  storageUtilizationScore: number;
  quantityScore: number;
  waitingTimeScore: number;
  weights: PriorityWeights;
  reason: string;
}

const URGENCY_SCORE_MAP: Record<UrgencyLevel, number> = {
  LOW: 25,
  MEDIUM: 50,
  HIGH: 80,
  CRITICAL: 100
};

const clamp0to100 = (val: number): number => Math.max(0, Math.min(100, Number(val.toFixed(2))));

/**
 * Operational Priority Scoring Engine.
 * Note: Weights (0.35 U, 0.30 S, 0.20 Q, 0.15 W) are configurable operational heuristics
 * for scheduling optimization and are NOT official statutory regulatory limits.
 */
export const calculatePriorityScore = (input: PriorityInput): PriorityResult => {
  const weights = input.weights ?? DEFAULT_PRIORITY_WEIGHTS;
  const weightSum = weights.u + weights.s + weights.q + weights.w;
  const normWeights: PriorityWeights =
    Math.abs(weightSum - 1) > 0.001 && weightSum > 0
      ? {
          u: weights.u / weightSum,
          s: weights.s / weightSum,
          q: weights.q / weightSum,
          w: weights.w / weightSum
        }
      : weights;

  const urgencyScore = clamp0to100(URGENCY_SCORE_MAP[input.urgency] ?? 50);

  const capacity = Math.max(1, input.storageCapacityKg);
  const storageRatio = (Math.max(0, input.currentStoredKg) / capacity) * 100;
  const storageUtilizationScore = clamp0to100(storageRatio);

  const maxQty = Math.max(1, input.maxReferenceQuantityKg ?? 250);
  const quantityScore = clamp0to100((Math.max(0, input.requestQuantityKg) / maxQty) * 100);

  const maxWait = Math.max(1, input.maxReferenceWaitHours ?? 48);
  const waitingTimeScore = clamp0to100((Math.max(0, input.waitingHours) / maxWait) * 100);

  const rawScore =
    normWeights.u * urgencyScore +
    normWeights.s * storageUtilizationScore +
    normWeights.q * quantityScore +
    normWeights.w * waitingTimeScore;

  const priorityScore = clamp0to100(rawScore);

  let priorityLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' = 'LOW';
  if (priorityScore >= 75) priorityLevel = 'CRITICAL';
  else if (priorityScore >= 55) priorityLevel = 'HIGH';
  else if (priorityScore >= 35) priorityLevel = 'MEDIUM';

  const drivers: string[] = [];
  if (urgencyScore >= 80) drivers.push(`high urgency (${input.urgency})`);
  if (storageUtilizationScore >= 70)
    drivers.push(`storage utilization at ${storageUtilizationScore.toFixed(0)}%`);
  if (quantityScore >= 60) drivers.push(`large waste volume (${input.requestQuantityKg} kg)`);
  if (waitingTimeScore >= 50) drivers.push(`waiting ${input.waitingHours.toFixed(1)} hrs`);

  const reason =
    drivers.length > 0
      ? `Priority ${priorityLevel} (${priorityScore}/100) driven by ${drivers.join(', ')}.`
      : `Priority ${priorityLevel} (${priorityScore}/100) based on balanced operational load.`;

  return {
    priorityScore,
    priorityLevel,
    urgencyScore,
    storageUtilizationScore,
    quantityScore,
    waitingTimeScore,
    weights: normWeights,
    reason
  };
};

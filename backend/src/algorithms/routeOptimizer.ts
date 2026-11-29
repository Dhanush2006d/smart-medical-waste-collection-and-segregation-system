import axios from 'axios';
import { env } from '../config/env';

export interface GeoPoint {
  id: string;
  label: string;
  latitude: number;
  longitude: number;
  requestId?: string;
  hospitalId?: string;
  quantityKg?: number;
  priorityScore?: number;
}

const EARTH_RADIUS_KM = 6371;

const toRad = (deg: number): number => (deg * Math.PI) / 180;

/**
 * Haversine great-circle distance in kilometers.
 */
export const haversineDistanceKm = (
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number => {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lon2) ||
    lat1 < -90 ||
    lat1 > 90 ||
    lat2 < -90 ||
    lat2 > 90 ||
    lon1 < -180 ||
    lon1 > 180 ||
    lon2 < -180 ||
    lon2 > 180
  ) {
    throw new Error('Invalid geographic coordinates provided to Haversine calculation');
  }

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(3));
};

/**
 * Builds an N x N Haversine distance matrix for a list of points.
 */
export const buildHaversineMatrix = (points: GeoPoint[]): number[][] => {
  const n = points.length;
  const matrix: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = haversineDistanceKm(
        points[i].latitude,
        points[i].longitude,
        points[j].latitude,
        points[j].longitude
      );
      matrix[i][j] = d;
      matrix[j][i] = d;
    }
  }
  return matrix;
};

/**
 * Computes total tour distance given index sequence [0, ...stopIndices, endIdx].
 */
export const computeTourDistance = (order: number[], matrix: number[][]): number => {
  let total = 0;
  for (let i = 0; i < order.length - 1; i++) {
    total += matrix[order[i]][order[i + 1]];
  }
  return Number(total.toFixed(3));
};

/**
 * Nearest Neighbor heuristic starting at index 0 (depot) and ending at endIdx (treatment facility),
 * visiting all intermediate stop indices [1 .. n-2].
 * Priority-weighted tie-breaking avoids delaying critical stops excessively.
 */
export const nearestNeighborOrder = (
  points: GeoPoint[],
  matrix: number[][],
  startIdx = 0,
  endIdx = points.length - 1
): number[] => {
  const unvisited = new Set<number>();
  for (let i = 0; i < points.length; i++) {
    if (i !== startIdx && i !== endIdx) {
      unvisited.add(i);
    }
  }

  const order: number[] = [startIdx];
  let current = startIdx;

  while (unvisited.size > 0) {
    let bestNext = -1;
    let bestCost = Infinity;

    for (const candidate of unvisited) {
      const dist = matrix[current][candidate];
      const priorityBonus = (points[candidate].priorityScore ?? 50) * 0.02;
      const effectiveCost = dist - priorityBonus;
      if (effectiveCost < bestCost) {
        bestCost = effectiveCost;
        bestNext = candidate;
      }
    }

    order.push(bestNext);
    unvisited.delete(bestNext);
    current = bestNext;
  }

  if (endIdx !== startIdx) {
    order.push(endIdx);
  }
  return order;
};

/**
 * 2-opt local search improvement keeping startIdx (first element) and endIdx (last element) fixed.
 */
export const twoOptImprove = (initialOrder: number[], matrix: number[][]): number[] => {
  if (initialOrder.length <= 4) return [...initialOrder];
  let best = [...initialOrder];
  let bestDist = computeTourDistance(best, matrix);
  let improved = true;

  while (improved) {
    improved = false;
    for (let i = 1; i < best.length - 2; i++) {
      for (let k = i + 1; k < best.length - 1; k++) {
        const candidate = [
          ...best.slice(0, i),
          ...best.slice(i, k + 1).reverse(),
          ...best.slice(k + 1)
        ];
        const candidateDist = computeTourDistance(candidate, matrix);
        if (candidateDist + 1e-6 < bestDist) {
          best = candidate;
          bestDist = candidateDist;
          improved = true;
        }
      }
    }
  }
  return best;
};

export interface RouteOptimizationOutput {
  orderedStops: GeoPoint[];
  originalDistanceKm: number;
  optimizedDistanceKm: number;
  distanceReductionPct: number;
  estimatedDurationMin: number | null;
  distanceMethod: 'OSRM_ROAD_NETWORK' | 'HAVERSINE_FALLBACK';
  geometryCoordinates: [number, number][];
}

export const optimizeCollectionRoute = async (
  depot: GeoPoint,
  stops: GeoPoint[],
  facility: GeoPoint,
  useExternalOsrm = true
): Promise<RouteOptimizationOutput> => {
  if (stops.length === 0) {
    return {
      orderedStops: [],
      originalDistanceKm: 0,
      optimizedDistanceKm: 0,
      distanceReductionPct: 0,
      estimatedDurationMin: null,
      distanceMethod: 'HAVERSINE_FALLBACK',
      geometryCoordinates: [
        [depot.latitude, depot.longitude],
        [facility.latitude, facility.longitude]
      ]
    };
  }

  const allPoints: GeoPoint[] = [depot, ...stops, facility];
  const haversineMatrix = buildHaversineMatrix(allPoints);
  let distanceMatrix = haversineMatrix;
  let distanceMethod: 'OSRM_ROAD_NETWORK' | 'HAVERSINE_FALLBACK' = 'HAVERSINE_FALLBACK';

  // Attempt OSRM distance table if enabled
  if (useExternalOsrm && env.nodeEnv !== 'test') {
    try {
      const coords = allPoints.map((p) => `${p.longitude},${p.latitude}`).join(';');
      const tableUrl = `${env.osrmBaseUrl}/table/v1/driving/${coords}?annotations=distance`;
      const resp = await axios.get(tableUrl, { timeout: 3500 });
      if (resp.data?.code === 'Ok' && Array.isArray(resp.data.distances)) {
        distanceMatrix = resp.data.distances.map((row: number[]) =>
          row.map((meters: number) => Number(((meters ?? 0) / 1000).toFixed(3)))
        );
        distanceMethod = 'OSRM_ROAD_NETWORK';
      }
    } catch {
      // Safe fallback to Haversine straight-line distance
      distanceMethod = 'HAVERSINE_FALLBACK';
    }
  }

  // Original order = input order [0, 1..stops.length, stops.length + 1]
  const originalOrder = allPoints.map((_, idx) => idx);
  const originalDistanceKm = computeTourDistance(originalOrder, distanceMatrix);

  // Nearest Neighbor -> 2-opt
  const nnOrder = nearestNeighborOrder(allPoints, distanceMatrix, 0, allPoints.length - 1);
  const optimizedOrder = twoOptImprove(nnOrder, distanceMatrix);
  const optimizedDistanceKm = computeTourDistance(optimizedOrder, distanceMatrix);

  const orderedPoints = optimizedOrder.map((idx) => allPoints[idx]);
  const orderedStops = orderedPoints.slice(1, orderedPoints.length - 1);

  const reduction =
    originalDistanceKm > 0
      ? Number((((originalDistanceKm - optimizedDistanceKm) / originalDistanceKm) * 100).toFixed(2))
      : 0;

  let geometryCoordinates: [number, number][] = orderedPoints.map((p) => [
    p.latitude,
    p.longitude
  ]);
  let estimatedDurationMin: number | null = null;

  // Fetch road polyline & travel time from OSRM only when OSRM is active; never fabricate road times in fallback
  if (distanceMethod === 'OSRM_ROAD_NETWORK' && useExternalOsrm && env.nodeEnv !== 'test') {
    try {
      const coords = orderedPoints.map((p) => `${p.longitude},${p.latitude}`).join(';');
      const routeUrl = `${env.osrmBaseUrl}/route/v1/driving/${coords}?overview=full&geometries=geojson`;
      const routeResp = await axios.get(routeUrl, { timeout: 3500 });
      const route = routeResp.data?.routes?.[0];
      if (route?.geometry?.coordinates) {
        geometryCoordinates = route.geometry.coordinates.map(
          ([lng, lat]: [number, number]) => [lat, lng] as [number, number]
        );
        estimatedDurationMin = Math.round((route.duration ?? 0) / 60);
      }
    } catch {
      // Keep straight-line polyline if geometry call fails
      distanceMethod = 'HAVERSINE_FALLBACK';
      estimatedDurationMin = null;
    }
  }

  return {
    orderedStops,
    originalDistanceKm,
    optimizedDistanceKm,
    distanceReductionPct: Math.max(0, reduction),
    estimatedDurationMin,
    distanceMethod,
    geometryCoordinates
  };
};

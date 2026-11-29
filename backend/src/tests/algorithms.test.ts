import { calculatePriorityScore } from '../algorithms/priorityEngine';
import { classifyByRules } from '../algorithms/classificationEngine';
import {
  haversineDistanceKm,
  optimizeCollectionRoute
} from '../algorithms/routeOptimizer';
import { evaluateVehicleAssignments } from '../algorithms/vehicleAssignment';

describe('Priority Scoring Engine', () => {
  it('computes exact weighted formula (0.35*U + 0.30*S + 0.20*Q + 0.15*W)', () => {
    const res = calculatePriorityScore({
      urgency: 'CRITICAL', // U = 100
      currentStoredKg: 100,
      storageCapacityKg: 200, // S = 50
      requestQuantityKg: 125,
      maxReferenceQuantityKg: 250, // Q = 50
      waitingHours: 24,
      maxReferenceWaitHours: 48 // W = 50
    });
    // 0.35*100 + 0.30*50 + 0.20*50 + 0.15*50 = 35 + 15 + 10 + 7.5 = 67.5
    expect(res.priorityScore).toBe(67.5);
    expect(res.priorityLevel).toBe('HIGH');
  });
});

describe('BMW 2016 Rule-Based Classification Engine', () => {
  it('classifies sharps/needles to WHITE', () => {
    const res = classifyByRules('Needles', 'Used hypodermic needles and scalpel blades');
    expect(res.suggestedCategory).toBe('WHITE');
    expect(res.requiresHumanVerification).toBe(true);
  });

  it('classifies IV tubing to RED', () => {
    const res = classifyByRules('IV Tubing and Bottles', 'Contaminated saline plastic tubing');
    expect(res.suggestedCategory).toBe('RED');
  });

  it('routes cytotoxic vials to YELLOW per BMW Rules 2016', () => {
    const res = classifyByRules('Glass Vial', 'Discarded cytotoxic chemotherapy vial');
    expect(res.suggestedCategory).toBe('YELLOW');
  });
});

describe('Vehicle Assignment Constraints', () => {
  it('rejects capacity violations, incompatible categories, and unavailable vehicles', () => {
    const recs = evaluateVehicleAssignments(
      {
        hospitalLatitude: 13.0067,
        hospitalLongitude: 80.2565,
        requiredCategories: ['YELLOW', 'WHITE'],
        estimatedQuantityKg: 120,
        priorityScore: 80
      },
      [
        {
          id: 'v1',
          registrationNumber: 'TN-CAP-FAIL',
          vehicleType: 'Van',
          maxPayloadKg: 150,
          currentLoadKg: 50, // only 100 free < 120
          status: 'AVAILABLE',
          compatibleCategories: ['YELLOW', 'WHITE'],
          latitude: 13.01,
          longitude: 80.25,
          assignedCollectorId: 'c1',
          collectorName: 'C1',
          collectorAvailable: true
        },
        {
          id: 'v2',
          registrationNumber: 'TN-COMPAT-FAIL',
          vehicleType: 'Van',
          maxPayloadKg: 500,
          currentLoadKg: 0,
          status: 'AVAILABLE',
          compatibleCategories: ['RED', 'BLUE'], // missing YELLOW, WHITE
          latitude: 13.01,
          longitude: 80.25,
          assignedCollectorId: 'c2',
          collectorName: 'C2',
          collectorAvailable: true
        },
        {
          id: 'v3',
          registrationNumber: 'TN-MAINT-FAIL',
          vehicleType: 'Van',
          maxPayloadKg: 500,
          currentLoadKg: 0,
          status: 'MAINTENANCE',
          compatibleCategories: ['YELLOW', 'WHITE'],
          latitude: 13.01,
          longitude: 80.25,
          assignedCollectorId: 'c3',
          collectorName: 'C3',
          collectorAvailable: true
        },
        {
          id: 'v4',
          registrationNumber: 'TN-VALID',
          vehicleType: 'Van',
          maxPayloadKg: 500,
          currentLoadKg: 100,
          status: 'AVAILABLE',
          compatibleCategories: ['YELLOW', 'RED', 'WHITE', 'BLUE'],
          latitude: 13.02,
          longitude: 80.24,
          assignedCollectorId: 'c4',
          collectorName: 'C4',
          collectorAvailable: true
        }
      ]
    );

    expect(recs[0].registrationNumber).toBe('TN-VALID');
    expect(recs[0].eligible).toBe(true);
    expect(recs.find((r) => r.registrationNumber === 'TN-CAP-FAIL')?.eligible).toBe(false);
    expect(recs.find((r) => r.registrationNumber === 'TN-COMPAT-FAIL')?.eligible).toBe(false);
    expect(recs.find((r) => r.registrationNumber === 'TN-MAINT-FAIL')?.eligible).toBe(false);
  });
});

describe('Route Optimization Engine', () => {
  it('throws on invalid geographic coordinates', () => {
    expect(() => haversineDistanceKm(120, 80, 13, 80)).toThrow();
  });

  it('reduces or matches route distance across multiple Chennai stops with 2-opt', async () => {
    const depot = { id: 'depot', label: 'Guindy Depot', latitude: 13.0102, longitude: 80.2155 };
    const facility = { id: 'fac', label: 'Manali CBWTF', latitude: 13.1667, longitude: 80.2667 };
    const zigZagStops = [
      { id: 's1', label: 'North Ambattur', latitude: 13.1143, longitude: 80.1548, priorityScore: 50 },
      { id: 's2', label: 'South Tambaram', latitude: 12.9249, longitude: 80.1, priorityScore: 80 },
      { id: 's3', label: 'Central T. Nagar', latitude: 13.0418, longitude: 80.2341, priorityScore: 65 },
      { id: 's4', label: 'Adyar', latitude: 13.0067, longitude: 80.2565, priorityScore: 60 }
    ];

    const out = await optimizeCollectionRoute(depot, zigZagStops, facility, false);
    expect(out.orderedStops).toHaveLength(4);
    expect(out.optimizedDistanceKm).toBeLessThanOrEqual(out.originalDistanceKm);
    expect(out.distanceMethod).toBe('HAVERSINE_FALLBACK');
    expect(out.estimatedDurationMin).toBeNull();
  });
});

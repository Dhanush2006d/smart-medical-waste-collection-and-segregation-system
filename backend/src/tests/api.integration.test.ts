import request from 'supertest';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../app';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { env } from '../config/env';
import { User } from '../models/User';
import { Hospital } from '../models/Hospital';
import { WasteCategory } from '../models/WasteCategory';
import { TreatmentFacility } from '../models/TreatmentFacility';
import { Vehicle } from '../models/Vehicle';
import { Collector } from '../models/Collector';
import { TrackingEvent } from '../models/TrackingEvent';

let mongoServer: MongoMemoryServer;
const app = createApp();

let superToken = '';
let hospAToken = '';
let hospBToken = '';
let collectorAToken = '';
let collectorBToken = '';
let facility1Token = '';
let facility2Token = '';

let hospitalAId = '';
let hospitalBId = '';
let vehicleId = '';
let collectorAId = '';
let facility1Id = '';

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDatabase(mongoServer.getUri());

  await WasteCategory.insertMany([
    {
      name: 'Yellow',
      color: 'YELLOW',
      colorHex: '#FACC15',
      description: 'Infectious',
      acceptedWasteTypes: ['Soiled Waste'],
      segregationInstructions: 'Yellow bag',
      handlingRequirements: 'Incineration',
      enabled: true
    },
    {
      name: 'Red',
      color: 'RED',
      colorHex: '#E50914',
      description: 'Plastics',
      acceptedWasteTypes: ['IV Tubing'],
      segregationInstructions: 'Red bag',
      handlingRequirements: 'Autoclaving',
      enabled: true
    }
  ]);

  const [hospA, hospB] = await Hospital.insertMany([
    {
      name: 'Hospital A',
      registrationId: 'REG-A',
      address: 'Addr A',
      city: 'Chennai',
      state: 'TN',
      pinCode: '600001',
      latitude: 13.01,
      longitude: 80.25,
      contactPerson: 'A',
      contactPhone: '9000000001',
      contactEmail: 'a@test.local',
      hospitalType: 'GENERAL',
      storageCapacityKg: 200
    },
    {
      name: 'Hospital B',
      registrationId: 'REG-B',
      address: 'Addr B',
      city: 'Chennai',
      state: 'TN',
      pinCode: '600002',
      latitude: 13.08,
      longitude: 80.21,
      contactPerson: 'B',
      contactPhone: '9000000002',
      contactEmail: 'b@test.local',
      hospitalType: 'GENERAL',
      storageCapacityKg: 200
    }
  ]);
  hospitalAId = hospA._id.toString();
  hospitalBId = hospB._id.toString();

  const [fac1, fac2] = await TreatmentFacility.insertMany([
    {
      name: 'Facility 1',
      authorizationCode: 'FAC-1',
      address: 'Manali',
      city: 'Chennai',
      state: 'TN',
      pinCode: '600068',
      latitude: 13.16,
      longitude: 80.26,
      contactPerson: 'F1',
      contactPhone: '9000000011',
      contactEmail: 'f1@test.local',
      supportedMethods: ['INCINERATION'],
      dailyCapacityKg: 1000
    },
    {
      name: 'Facility 2',
      authorizationCode: 'FAC-2',
      address: 'South',
      city: 'Chennai',
      state: 'TN',
      pinCode: '603209',
      latitude: 12.79,
      longitude: 80.02,
      contactPerson: 'F2',
      contactPhone: '9000000012',
      contactEmail: 'f2@test.local',
      supportedMethods: ['INCINERATION'],
      dailyCapacityKg: 1000
    }
  ]);
  facility1Id = fac1._id.toString();

  const hash = await bcrypt.hash('Test@1234', 10);
  const [uSuper, uHospA, uHospB, uColA, uColB, uFac1, uFac2] = await User.insertMany([
    { name: 'Super', email: 'super@test.local', passwordHash: hash, role: 'SUPER_ADMIN', isActive: true },
    {
      name: 'HospA',
      email: 'hospa@test.local',
      passwordHash: hash,
      role: 'HOSPITAL_ADMIN',
      organizationId: hospA._id,
      organizationType: 'HOSPITAL',
      isActive: true
    },
    {
      name: 'HospB',
      email: 'hospb@test.local',
      passwordHash: hash,
      role: 'HOSPITAL_ADMIN',
      organizationId: hospB._id,
      organizationType: 'HOSPITAL',
      isActive: true
    },
    { name: 'ColA', email: 'cola@test.local', passwordHash: hash, role: 'COLLECTION_AGENT', isActive: true },
    { name: 'ColB', email: 'colb@test.local', passwordHash: hash, role: 'COLLECTION_AGENT', isActive: true },
    {
      name: 'Fac1',
      email: 'fac1@test.local',
      passwordHash: hash,
      role: 'TREATMENT_OPERATOR',
      organizationId: fac1._id,
      organizationType: 'TREATMENT_FACILITY',
      isActive: true
    },
    {
      name: 'Fac2',
      email: 'fac2@test.local',
      passwordHash: hash,
      role: 'TREATMENT_OPERATOR',
      organizationId: fac2._id,
      organizationType: 'TREATMENT_FACILITY',
      isActive: true
    }
  ]);

  const veh = await Vehicle.create({
    registrationNumber: 'TN-TEST-101',
    vehicleType: 'Bio-Van',
    maxPayloadKg: 300,
    currentLoadKg: 0,
    status: 'AVAILABLE',
    compatibleCategories: ['YELLOW', 'RED'],
    depotLocation: { label: 'Depot', latitude: 13.02, longitude: 80.22 },
    simulatedCurrentLocation: { latitude: 13.02, longitude: 80.22, isSimulated: true, updatedAt: new Date() }
  });
  vehicleId = veh._id.toString();

  const [cA] = await Collector.insertMany([
    {
      userId: uColA._id,
      employeeCode: 'COL-A',
      name: 'Collector A',
      phone: '9111111111',
      licenseNumber: 'LIC-A',
      availabilityStatus: 'AVAILABLE',
      assignedVehicleId: veh._id
    },
    {
      userId: uColB._id,
      employeeCode: 'COL-B',
      name: 'Collector B',
      phone: '9222222222',
      licenseNumber: 'LIC-B',
      availabilityStatus: 'AVAILABLE'
    }
  ]);
  collectorAId = cA._id.toString();
  veh.assignedCollectorId = cA._id;
  await veh.save();

  const loginAs = async (email: string) => {
    const r = await request(app).post('/api/v1/auth/login').send({ email, password: 'Test@1234' });
    return r.body.data.token as string;
  };

  superToken = await loginAs('super@test.local');
  hospAToken = await loginAs('hospa@test.local');
  hospBToken = await loginAs('hospb@test.local');
  collectorAToken = await loginAs('cola@test.local');
  collectorBToken = await loginAs('colb@test.local');
  facility1Token = await loginAs('fac1@test.local');
  facility2Token = await loginAs('fac2@test.local');
});

afterAll(async () => {
  await disconnectDatabase();
  await mongoServer.stop();
});

describe('Authentication & Security', () => {
  it('rejects invalid password with 401', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'super@test.local', password: 'WrongPassword' });
    expect(res.status).toBe(401);
  });

  it('rejects expired JWT token with 401', async () => {
    const expiredToken = jwt.sign({ sub: '000000000000000000000000' }, env.jwtSecret, {
      expiresIn: -10
    });
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated access to protected routes', async () => {
    const res = await request(app).get('/api/v1/hospitals');
    expect(res.status).toBe(401);
  });
});

describe('Organization Isolation & Waste Validation', () => {
  it('prevents Hospital A from querying Hospital B records', async () => {
    const res = await request(app)
      .get(`/api/v1/waste-records?hospitalId=${hospitalBId}`)
      .set('Authorization', `Bearer ${hospAToken}`);
    expect(res.status).toBe(403);
  });

  it('rejects negative waste quantity and invalid category', async () => {
    const negRes = await request(app)
      .post('/api/v1/waste-records')
      .set('Authorization', `Bearer ${hospAToken}`)
      .send({
        departmentName: 'ICU',
        wasteColor: 'YELLOW',
        wasteType: 'Soiled Waste',
        quantityKg: -5,
        generatedAt: new Date().toISOString(),
        storageLocation: 'Bay 1'
      });
    expect(negRes.status).toBe(400);

    const badCatRes = await request(app)
      .post('/api/v1/waste-records')
      .set('Authorization', `Bearer ${hospAToken}`)
      .send({
        departmentName: 'ICU',
        wasteColor: 'PURPLE',
        wasteType: 'Unknown',
        quantityKg: 5,
        generatedAt: new Date().toISOString(),
        storageLocation: 'Bay 1'
      });
    expect(badCatRes.status).toBe(400);
  });
});

describe('End-to-End Lifecycle, Traceability, Discrepancy & Treatment Authorization', () => {
  let wasteRecordId = '';
  let requestId = '';
  let consignmentId = '';
  let trackingId = '';
  let treatmentRecordId = '';

  it('creates valid waste record and collection request with unique tracking ID', async () => {
    const wRes = await request(app)
      .post('/api/v1/waste-records')
      .set('Authorization', `Bearer ${hospAToken}`)
      .send({
        departmentName: 'OT',
        wasteColor: 'YELLOW',
        wasteType: 'Soiled Waste',
        quantityKg: 40,
        generatedAt: new Date().toISOString(),
        storageLocation: 'OT Storage',
        humanVerified: true
      });
    expect(wRes.status).toBe(201);
    wasteRecordId = wRes.body.data._id;

    const rRes = await request(app)
      .post('/api/v1/collection-requests')
      .set('Authorization', `Bearer ${hospAToken}`)
      .send({
        wasteRecordIds: [wasteRecordId],
        collectionLocation: 'Gate 2 Bio Bay',
        preferredWindowStart: new Date().toISOString(),
        preferredWindowEnd: new Date(Date.now() + 3600000).toISOString(),
        urgency: 'HIGH'
      });
    expect(rRes.status).toBe(201);
    requestId = rRes.body.data._id;
    consignmentId = rRes.body.data.consignmentId;
    expect(rRes.body.data.priorityScore).toBeGreaterThan(0);

    // Prevent duplicate collection request for the same waste record
    const dupRes = await request(app)
      .post('/api/v1/collection-requests')
      .set('Authorization', `Bearer ${hospAToken}`)
      .send({
        wasteRecordIds: [wasteRecordId],
        collectionLocation: 'Gate 2',
        preferredWindowStart: new Date().toISOString(),
        preferredWindowEnd: new Date(Date.now() + 3600000).toISOString(),
        urgency: 'LOW'
      });
    expect(dupRes.status).toBe(409);
  });

  it('rejects skipping workflow stages and enforces collector/facility isolation', async () => {
    // Cannot jump from PENDING directly to COLLECTED
    const skipRes = await request(app)
      .patch(`/api/v1/collection-requests/${requestId}/collect`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ actualCollectedKg: 40 });
    expect(skipRes.status).toBe(400);

    // Approve -> Assign
    const appRes = await request(app)
      .patch(`/api/v1/collection-requests/${requestId}/approve`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(appRes.status).toBe(200);

    const assignRes = await request(app)
      .post(`/api/v1/assignments/${requestId}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({
        vehicleId,
        collectorId: collectorAId,
        treatmentFacilityId: facility1Id
      });
    expect(assignRes.status).toBe(200);

    // Collector B (unassigned) cannot act on Collector A's request
    const unauthCol = await request(app)
      .patch(`/api/v1/collection-requests/${requestId}/en-route`)
      .set('Authorization', `Bearer ${collectorBToken}`);
    expect(unauthCol.status).toBe(403);

    // Collector A moves en route -> collects 40 kg -> starts transit
    expect(
      (
        await request(app)
          .patch(`/api/v1/collection-requests/${requestId}/en-route`)
          .set('Authorization', `Bearer ${collectorAToken}`)
      ).status
    ).toBe(200);

    expect(
      (
        await request(app)
          .patch(`/api/v1/collection-requests/${requestId}/collect`)
          .set('Authorization', `Bearer ${collectorAToken}`)
          .send({ actualCollectedKg: 40 })
      ).status
    ).toBe(200);

    expect(
      (
        await request(app)
          .patch(`/api/v1/collection-requests/${requestId}/transit`)
          .set('Authorization', `Bearer ${collectorAToken}`)
      ).status
    ).toBe(200);

    // Facility 2 cannot receive Facility 1's consignment
    const crossFac = await request(app)
      .post('/api/v1/treatments/receive')
      .set('Authorization', `Bearer ${facility2Token}`)
      .send({ consignmentId, receivedQuantityKg: 35 });
    expect(crossFac.status).toBe(403);

    // Facility 1 receives 34 kg -> triggers weight discrepancy detection (40 vs 34)
    const recRes = await request(app)
      .post('/api/v1/treatments/receive')
      .set('Authorization', `Bearer ${facility1Token}`)
      .send({ consignmentId, receivedQuantityKg: 34 });
    expect(recRes.status).toBe(201);
    expect(recRes.body.data.discrepancyReported).toBe(true);
    treatmentRecordId = recRes.body.data._id;
    trackingId = recRes.body.data.trackingId;

    // Hospital Admin cannot mark treatment completed
    const hospAttempt = await request(app)
      .patch(`/api/v1/treatments/${treatmentRecordId}/lifecycle`)
      .set('Authorization', `Bearer ${hospAToken}`)
      .send({ action: 'COMPLETE_TREATMENT' });
    expect(hospAttempt.status).toBe(403);

    // Facility 1 starts, completes treatment, and records disposal
    expect(
      (
        await request(app)
          .patch(`/api/v1/treatments/${treatmentRecordId}/lifecycle`)
          .set('Authorization', `Bearer ${facility1Token}`)
          .send({ action: 'START_TREATMENT', treatmentMethod: 'INCINERATION' })
      ).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .patch(`/api/v1/treatments/${treatmentRecordId}/lifecycle`)
          .set('Authorization', `Bearer ${facility1Token}`)
          .send({ action: 'COMPLETE_TREATMENT' })
      ).status
    ).toBe(200);
    expect(
      (
        await request(app)
          .patch(`/api/v1/treatments/${treatmentRecordId}/lifecycle`)
          .set('Authorization', `Bearer ${facility1Token}`)
          .send({ action: 'RECORD_DISPOSAL' })
      ).status
    ).toBe(200);

    // Hospital B cannot view Hospital A's consignment tracking timeline
    const crossTrack = await request(app)
      .get(`/api/v1/tracking/${trackingId}`)
      .set('Authorization', `Bearer ${hospBToken}`);
    expect(crossTrack.status).toBe(403);

    // Super Admin views complete append-only timeline
    const trackRes = await request(app)
      .get(`/api/v1/tracking/${trackingId}`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(trackRes.status).toBe(200);
    expect(trackRes.body.data.consignment.discrepancyDetected).toBe(true);
    expect(trackRes.body.data.events.length).toBeGreaterThanOrEqual(8);

    // Verify TrackingEvent append-only guard blocks updates
    await expect(
      TrackingEvent.updateOne({ trackingId }, { $set: { notes: 'tampered' } })
    ).rejects.toThrow(/append-only/i);
  });
});

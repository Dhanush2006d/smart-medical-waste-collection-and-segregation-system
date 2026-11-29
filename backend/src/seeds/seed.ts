import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { User } from '../models/User';
import { Hospital } from '../models/Hospital';
import { Department } from '../models/Department';
import { WasteCategory } from '../models/WasteCategory';
import { WasteRecord } from '../models/WasteRecord';
import { CollectionRequest } from '../models/CollectionRequest';
import { Vehicle } from '../models/Vehicle';
import { Collector } from '../models/Collector';
import { Route } from '../models/Route';
import { Consignment } from '../models/Consignment';
import { TrackingEvent } from '../models/TrackingEvent';
import { TreatmentFacility } from '../models/TreatmentFacility';
import { TreatmentRecord } from '../models/TreatmentRecord';
import { Notification } from '../models/Notification';
import { AuditLog } from '../models/AuditLog';
import { Prediction } from '../models/Prediction';
import { AnomalyAlert } from '../models/AnomalyAlert';
import { calculatePriorityScore } from '../algorithms/priorityEngine';
import { optimizeCollectionRoute } from '../algorithms/routeOptimizer';
import { generateConsignmentQrDataUrl } from '../services/trackingService';
import { forecastWasteGeneration } from '../algorithms/intelligenceEngine';

const FICTIONAL_CHENNAI_HOSPITALS = [
  {
    name: '[DEMO - FICTIONAL] Adyar Coastal Medical Centre',
    registrationId: 'TN-CHN-DEMO-001',
    address: '14 Sardar Patel Road, Adyar',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pinCode: '600020',
    latitude: 13.0067,
    longitude: 80.2565,
    contactPerson: 'Dr. Kavitha Sundaram',
    contactPhone: '+91-98400-10001',
    contactEmail: 'adyar.demo@biotrackrx.local',
    hospitalType: 'MULTI_SPECIALTY' as const,
    storageCapacityKg: 250,
    currentStoredKg: 145
  },
  {
    name: '[DEMO - FICTIONAL] Anna Nagar Metro Care Hospital',
    registrationId: 'TN-CHN-DEMO-002',
    address: '82 2nd Avenue, Anna Nagar',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pinCode: '600040',
    latitude: 13.085,
    longitude: 80.2101,
    contactPerson: 'Dr. Ramesh Krishnan',
    contactPhone: '+91-98400-10002',
    contactEmail: 'annanagar.demo@biotrackrx.local',
    hospitalType: 'TEACHING' as const,
    storageCapacityKg: 320,
    currentStoredKg: 240
  },
  {
    name: '[DEMO - FICTIONAL] Velachery Lakeview Clinic & Trauma',
    registrationId: 'TN-CHN-DEMO-003',
    address: '45 Velachery Main Road, Velachery',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pinCode: '600042',
    latitude: 12.9815,
    longitude: 80.218,
    contactPerson: 'Dr. Meenakshi Iyer',
    contactPhone: '+91-98400-10003',
    contactEmail: 'velachery.demo@biotrackrx.local',
    hospitalType: 'GENERAL' as const,
    storageCapacityKg: 180,
    currentStoredKg: 90
  },
  {
    name: '[DEMO - FICTIONAL] T. Nagar Central Specialty Institute',
    registrationId: 'TN-CHN-DEMO-004',
    address: '21 Usman Road, T. Nagar',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pinCode: '600017',
    latitude: 13.0418,
    longitude: 80.2341,
    contactPerson: 'Dr. Arvind Natarajan',
    contactPhone: '+91-98400-10004',
    contactEmail: 'tnagar.demo@biotrackrx.local',
    hospitalType: 'MULTI_SPECIALTY' as const,
    storageCapacityKg: 280,
    currentStoredKg: 195
  },
  {
    name: '[DEMO - FICTIONAL] Tambaram Southern Health Hub',
    registrationId: 'TN-CHN-DEMO-005',
    address: '108 GST Road, Tambaram',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pinCode: '600045',
    latitude: 12.9249,
    longitude: 80.1,
    contactPerson: 'Dr. Priya Venkat',
    contactPhone: '+91-98400-10005',
    contactEmail: 'tambaram.demo@biotrackrx.local',
    hospitalType: 'GENERAL' as const,
    storageCapacityKg: 200,
    currentStoredKg: 110
  },
  {
    name: '[DEMO - FICTIONAL] Guindy Industrial & Surgical Centre',
    registrationId: 'TN-CHN-DEMO-006',
    address: '72 Mount Road, Guindy',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pinCode: '600032',
    latitude: 13.0068,
    longitude: 80.2206,
    contactPerson: 'Dr. Senthil Kumar',
    contactPhone: '+91-98400-10006',
    contactEmail: 'guindy.demo@biotrackrx.local',
    hospitalType: 'MULTI_SPECIALTY' as const,
    storageCapacityKg: 220,
    currentStoredKg: 75
  },
  {
    name: '[DEMO - FICTIONAL] Mylapore Heritage Infirmary',
    registrationId: 'TN-CHN-DEMO-007',
    address: '19 Luz Church Road, Mylapore',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pinCode: '600004',
    latitude: 13.0339,
    longitude: 80.2676,
    contactPerson: 'Dr. Lakshmi Narayanan',
    contactPhone: '+91-98400-10007',
    contactEmail: 'mylapore.demo@biotrackrx.local',
    hospitalType: 'GENERAL' as const,
    storageCapacityKg: 160,
    currentStoredKg: 60
  },
  {
    name: '[DEMO - FICTIONAL] Porur West Diagnostics & Care',
    registrationId: 'TN-CHN-DEMO-008',
    address: '54 Mount Poonamallee Road, Porur',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pinCode: '600116',
    latitude: 13.0382,
    longitude: 80.1565,
    contactPerson: 'Dr. Karthik Balaji',
    contactPhone: '+91-98400-10008',
    contactEmail: 'porur.demo@biotrackrx.local',
    hospitalType: 'DIAGNOSTIC' as const,
    storageCapacityKg: 150,
    currentStoredKg: 120
  },
  {
    name: '[DEMO - FICTIONAL] Perungudi OMR MedTech Hospital',
    registrationId: 'TN-CHN-DEMO-009',
    address: '301 Rajiv Gandhi Salai (OMR), Perungudi',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pinCode: '600096',
    latitude: 12.9654,
    longitude: 80.2461,
    contactPerson: 'Dr. Divya Subramanian',
    contactPhone: '+91-98400-10009',
    contactEmail: 'perungudi.demo@biotrackrx.local',
    hospitalType: 'MULTI_SPECIALTY' as const,
    storageCapacityKg: 260,
    currentStoredKg: 88
  },
  {
    name: '[DEMO - FICTIONAL] Ambattur North Medical Trust',
    registrationId: 'TN-CHN-DEMO-010',
    address: '67 CTH Road, Ambattur',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pinCode: '600053',
    latitude: 13.1143,
    longitude: 80.1548,
    contactPerson: 'Dr. Vigneshwar Rao',
    contactPhone: '+91-98400-10010',
    contactEmail: 'ambattur.demo@biotrackrx.local',
    hospitalType: 'GENERAL' as const,
    storageCapacityKg: 190,
    currentStoredKg: 135
  },
  {
    name: '[DEMO - FICTIONAL] Chromepet Care Pavilion',
    registrationId: 'TN-CHN-DEMO-011',
    address: '29 CLC Works Road, Chromepet',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pinCode: '600044',
    latitude: 12.9516,
    longitude: 80.1462,
    contactPerson: 'Dr. Anitha Rajendran',
    contactPhone: '+91-98400-10011',
    contactEmail: 'chromepet.demo@biotrackrx.local',
    hospitalType: 'CLINIC' as const,
    storageCapacityKg: 120,
    currentStoredKg: 54
  },
  {
    name: '[DEMO - FICTIONAL] Royapettah Civic Teaching Hospital',
    registrationId: 'TN-CHN-DEMO-012',
    address: '11 Whites Road, Royapettah',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pinCode: '600014',
    latitude: 13.0542,
    longitude: 80.264,
    contactPerson: 'Dr. Mohanavelu P.',
    contactPhone: '+91-98400-10012',
    contactEmail: 'royapettah.demo@biotrackrx.local',
    hospitalType: 'TEACHING' as const,
    storageCapacityKg: 350,
    currentStoredKg: 210
  }
];

export const seedDatabase = async (reset = true) => {
  if (reset) {
    await Promise.all([
      User.deleteMany({}),
      Hospital.deleteMany({}),
      Department.deleteMany({}),
      WasteCategory.deleteMany({}),
      WasteRecord.deleteMany({}),
      CollectionRequest.deleteMany({}),
      Vehicle.deleteMany({}),
      Collector.deleteMany({}),
      Route.deleteMany({}),
      Consignment.deleteMany({}),
      TrackingEvent.deleteMany({}),
      TreatmentFacility.deleteMany({}),
      TreatmentRecord.deleteMany({}),
      Notification.deleteMany({}),
      AuditLog.deleteMany({}),
      Prediction.deleteMany({}),
      AnomalyAlert.deleteMany({})
    ]);
  }

  // 1. Waste Categories (BMW Rules 2016 Schedule I)
  const categories = await WasteCategory.insertMany([
    {
      name: 'Yellow — Infectious & Anatomical',
      color: 'YELLOW',
      colorHex: '#FACC15',
      regulatorySchedule: 'BMW Management Rules, 2016 - Schedule I',
      description:
        'Human anatomical waste, animal anatomical waste, soiled waste, expired/discarded medicines, chemical waste, discarded linen, and microbiology/lab cultures.',
      acceptedWasteTypes: [
        'Human Anatomical Waste',
        'Animal Anatomical Waste',
        'Soiled Waste',
        'Expired or Discarded Medicines',
        'Chemical Waste',
        'Discarded Linen / Mattresses / Beddings',
        'Microbiology, Biotechnology and Clinical Laboratory Waste'
      ],
      segregationInstructions: 'Use Yellow colored non-chlorinated plastic bags or containers.',
      handlingRequirements:
        'Incineration, plasma pyrolysis, or deep burial (where permitted). Pre-treat microbiology/lab waste via autoclaving/microwaving before final disposal.',
      treatmentOptions: ['INCINERATION', 'AUTOCLAVING', 'CHEMICAL_DISINFECTION'],
      enabled: true
    },
    {
      name: 'Red — Contaminated Recyclable Plastics',
      color: 'RED',
      colorHex: '#E50914',
      regulatorySchedule: 'BMW Management Rules, 2016 - Schedule I',
      description:
        'Wastes generated from disposable items such as tubing, bottles, intravenous tubes and sets, catheters, urine bags, syringes (without needles), vacutainers and gloves.',
      acceptedWasteTypes: [
        'Contaminated Recyclable Plastic Waste',
        'IV Tubing and Bottles',
        'Catheters',
        'Urine Bags',
        'Syringes without Needles',
        'Vacutainers',
        'Plastic Gloves'
      ],
      segregationInstructions: 'Use Red colored non-chlorinated plastic bags or containers.',
      handlingRequirements:
        'Autoclaving or micro-waving/hydroclaving followed by shredding or mutilation; treated plastic sent to authorized recyclers only.',
      treatmentOptions: ['AUTOCLAVING', 'MICROWAVING', 'SHREDDING_AND_RECYCLING'],
      enabled: true
    },
    {
      name: 'White (Translucent) — Waste Sharps',
      color: 'WHITE',
      colorHex: '#F4F4F5',
      regulatorySchedule: 'BMW Management Rules, 2016 - Schedule I',
      description:
        'Needles, syringes with fixed needles, needles from needle tip cutter or burner, scalpels, blades, or any other contaminated sharp object that may cause puncture and cuts.',
      acceptedWasteTypes: [
        'Waste Sharps Including Metals',
        'Needles',
        'Syringes with Fixed Needles',
        'Scalpels',
        'Blades',
        'Lancets'
      ],
      segregationInstructions:
        'Use White (Translucent) puncture-proof, leak-proof, tamper-proof containers.',
      handlingRequirements:
        'Autoclaving or Dry Heat Sterilization followed by shredding or mutilation or encapsulation in metal container or sanitary landfill.',
      treatmentOptions: ['AUTOCLAVING', 'SHREDDING_AND_RECYCLING'],
      enabled: true
    },
    {
      name: 'Blue — Glassware & Metallic Implants',
      color: 'BLUE',
      colorHex: '#3B82F6',
      regulatorySchedule: 'BMW Management Rules, 2016 - Schedule I',
      description:
        'Broken or discarded and contaminated glass including medicine vials and ampoules (except those contaminated with cytotoxic wastes), and metallic body implants.',
      acceptedWasteTypes: [
        'Broken or Discarded Glassware',
        'Medicine Vials and Ampoules',
        'Metallic Body Implants'
      ],
      segregationInstructions:
        'Use puncture-proof and leak-proof boxes or containers with Blue colored marking.',
      handlingRequirements:
        'Disinfection (by soaking in sodium hypochlorite) or through autoclaving or microwaving or hydroclaving and then sent for recycling.',
      treatmentOptions: ['CHEMICAL_DISINFECTION', 'AUTOCLAVING', 'SHREDDING_AND_RECYCLING'],
      enabled: true
    }
  ]);

  const catMap = new Map(categories.map((c) => [c.color, c]));

  // 2. Hospitals (12 Fictional Chennai Hospitals)
  const hospitals = await Hospital.insertMany(
    FICTIONAL_CHENNAI_HOSPITALS.map((h) => ({
      ...h,
      verificationStatus: 'VERIFIED',
      isDemoData: true,
      isActive: true
    }))
  );

  // Departments per hospital
  const deptDocs: unknown[] = [];
  for (const hosp of hospitals) {
    deptDocs.push(
      { hospitalId: hosp._id, name: 'Emergency & Trauma', code: 'EMR', floorOrBlock: 'Ground Floor' },
      { hospitalId: hosp._id, name: 'Operation Theatre & ICU', code: 'ICU', floorOrBlock: '2nd Floor' },
      { hospitalId: hosp._id, name: 'Pathology & Microbiology Lab', code: 'LAB', floorOrBlock: '1st Floor' }
    );
  }
  const departments = await Department.insertMany(deptDocs);

  // 3. Treatment Facilities (2 Fictional Chennai CBWTFs)
  const facilities = await TreatmentFacility.insertMany([
    {
      name: '[DEMO - FICTIONAL] Chennai North Eco-CBWTF Facility',
      authorizationCode: 'TNPCB-DEMO-CBWTF-01',
      address: 'Plot 18, Manali Industrial Estate, North Chennai',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pinCode: '600068',
      latitude: 13.1667,
      longitude: 80.2667,
      contactPerson: 'Er. Balasubramanian V.',
      contactPhone: '+91-98400-20001',
      contactEmail: 'manali.cbwtf@biotrackrx.local',
      supportedMethods: [
        'INCINERATION',
        'AUTOCLAVING',
        'MICROWAVING',
        'SHREDDING_AND_RECYCLING'
      ],
      dailyCapacityKg: 3500,
      isActive: true,
      isDemoData: true
    },
    {
      name: '[DEMO - FICTIONAL] South Corridor Bio-Treatment Plant',
      authorizationCode: 'TNPCB-DEMO-CBWTF-02',
      address: 'Sector 4, Maraimalai Nagar Eco Park, South Chennai',
      city: 'Chennai',
      state: 'Tamil Nadu',
      pinCode: '603209',
      latitude: 12.7925,
      longitude: 80.0253,
      contactPerson: 'Er. Shanthi Priya',
      contactPhone: '+91-98400-20002',
      contactEmail: 'south.cbwtf@biotrackrx.local',
      supportedMethods: [
        'INCINERATION',
        'AUTOCLAVING',
        'CHEMICAL_DISINFECTION',
        'DEEP_BURIAL_OR_SECURED_LANDFILL'
      ],
      dailyCapacityKg: 2800,
      isActive: true,
      isDemoData: true
    }
  ]);

  // 4. Users (All 4 primary demo accounts + additional collectors/hospital admins)
  const demoPasswordHash = await bcrypt.hash('Demo@1234', 10);

  const superAdmin = await User.create({
    name: 'Dr. Arjun Menon (Super Admin)',
    email: 'admin@biotrackrx.demo',
    passwordHash: demoPasswordHash,
    role: 'SUPER_ADMIN',
    organizationType: 'SYSTEM',
    phone: '+91-98400-00001',
    isActive: true
  });

  const hospitalAdmin = await User.create({
    name: 'Kavitha Sundaram (Hospital Admin)',
    email: 'hospital@biotrackrx.demo',
    passwordHash: demoPasswordHash,
    role: 'HOSPITAL_ADMIN',
    organizationId: hospitals[0]._id,
    organizationType: 'HOSPITAL',
    phone: '+91-98400-10001',
    isActive: true
  });

  const hospitalAdmin2 = await User.create({
    name: 'Ramesh Krishnan (Hospital Admin 2)',
    email: 'hospital2@biotrackrx.demo',
    passwordHash: demoPasswordHash,
    role: 'HOSPITAL_ADMIN',
    organizationId: hospitals[1]._id,
    organizationType: 'HOSPITAL',
    phone: '+91-98400-10002',
    isActive: true
  });

  const collectorUser1 = await User.create({
    name: 'Murugan Selvam (Collection Agent)',
    email: 'collector@biotrackrx.demo',
    passwordHash: demoPasswordHash,
    role: 'COLLECTION_AGENT',
    organizationType: 'SYSTEM',
    phone: '+91-98400-30001',
    isActive: true
  });

  const extraCollectorUsers = await User.insertMany([
    {
      name: 'Suresh Babu (Agent)',
      email: 'collector2@biotrackrx.demo',
      passwordHash: demoPasswordHash,
      role: 'COLLECTION_AGENT',
      organizationType: 'SYSTEM',
      phone: '+91-98400-30002',
      isActive: true
    },
    {
      name: 'Deepak Raj (Agent)',
      email: 'collector3@biotrackrx.demo',
      passwordHash: demoPasswordHash,
      role: 'COLLECTION_AGENT',
      organizationType: 'SYSTEM',
      phone: '+91-98400-30003',
      isActive: true
    },
    {
      name: 'Prakash Pandian (Agent)',
      email: 'collector4@biotrackrx.demo',
      passwordHash: demoPasswordHash,
      role: 'COLLECTION_AGENT',
      organizationType: 'SYSTEM',
      phone: '+91-98400-30004',
      isActive: true
    },
    {
      name: 'Vimal Kumar (Agent)',
      email: 'collector5@biotrackrx.demo',
      passwordHash: demoPasswordHash,
      role: 'COLLECTION_AGENT',
      organizationType: 'SYSTEM',
      phone: '+91-98400-30005',
      isActive: true
    },
    {
      name: 'Manikandan R. (Agent)',
      email: 'collector6@biotrackrx.demo',
      passwordHash: demoPasswordHash,
      role: 'COLLECTION_AGENT',
      organizationType: 'SYSTEM',
      phone: '+91-98400-30006',
      isActive: true
    }
  ]);

  const facilityOperator = await User.create({
    name: 'Balasubramanian V. (Facility Operator)',
    email: 'facility@biotrackrx.demo',
    passwordHash: demoPasswordHash,
    role: 'TREATMENT_OPERATOR',
    organizationId: facilities[0]._id,
    organizationType: 'TREATMENT_FACILITY',
    phone: '+91-98400-20001',
    isActive: true
  });

  const facilityOperator2 = await User.create({
    name: 'Shanthi Priya (Facility Operator 2)',
    email: 'facility2@biotrackrx.demo',
    passwordHash: demoPasswordHash,
    role: 'TREATMENT_OPERATOR',
    organizationId: facilities[1]._id,
    organizationType: 'TREATMENT_FACILITY',
    phone: '+91-98400-20002',
    isActive: true
  });

  // 5. Vehicles & Collectors
  const vehicles = await Vehicle.insertMany([
    {
      registrationNumber: 'TN-01-DEMO-101',
      vehicleType: 'Refrigerated Bio-Van (Heavy)',
      maxPayloadKg: 800,
      currentLoadKg: 95,
      status: 'AVAILABLE',
      compatibleCategories: ['YELLOW', 'RED', 'WHITE', 'BLUE'],
      depotLocation: { label: 'Guindy Central Fleet Depot', latitude: 13.0102, longitude: 80.2155 },
      simulatedCurrentLocation: {
        latitude: 13.0102,
        longitude: 80.2155,
        isSimulated: true,
        updatedAt: new Date()
      },
      isDemoData: true
    },
    {
      registrationNumber: 'TN-01-DEMO-102',
      vehicleType: 'Closed Container Bio-Truck',
      maxPayloadKg: 600,
      currentLoadKg: 42,
      status: 'AVAILABLE',
      compatibleCategories: ['YELLOW', 'RED', 'WHITE', 'BLUE'],
      depotLocation: { label: 'Anna Nagar West Hub', latitude: 13.089, longitude: 80.201 },
      simulatedCurrentLocation: {
        latitude: 13.089,
        longitude: 80.201,
        isSimulated: true,
        updatedAt: new Date()
      },
      isDemoData: true
    },
    {
      registrationNumber: 'TN-01-DEMO-103',
      vehicleType: 'Compact Sharps & Plastic Carrier',
      maxPayloadKg: 350,
      currentLoadKg: 0,
      status: 'AVAILABLE',
      compatibleCategories: ['RED', 'WHITE', 'BLUE'],
      depotLocation: { label: 'Tambaram South Yard', latitude: 12.931, longitude: 80.115 },
      simulatedCurrentLocation: {
        latitude: 12.931,
        longitude: 80.115,
        isSimulated: true,
        updatedAt: new Date()
      },
      isDemoData: true
    },
    {
      registrationNumber: 'TN-01-DEMO-104',
      vehicleType: 'Heavy Anatomical Bio-Carrier',
      maxPayloadKg: 950,
      currentLoadKg: 0,
      status: 'MAINTENANCE',
      compatibleCategories: ['YELLOW', 'RED'],
      depotLocation: { label: 'Manali Depot', latitude: 13.162, longitude: 80.261 },
      simulatedCurrentLocation: {
        latitude: 13.162,
        longitude: 80.261,
        isSimulated: true,
        updatedAt: new Date()
      },
      isDemoData: true
    }
  ]);

  const allCollectorUsers = [collectorUser1, ...extraCollectorUsers];
  const collectors = await Collector.insertMany(
    allCollectorUsers.map((u, idx) => ({
      userId: u._id,
      employeeCode: `AGT-CHN-00${idx + 1}`,
      name: u.name.replace(/\s*\(.*?\)/, ''),
      phone: u.phone || '+91-98400-30000',
      licenseNumber: `TN01-HAZ-2026-0${idx + 1}`,
      availabilityStatus: idx < 3 ? 'AVAILABLE' : idx === 3 ? 'ON_DUTY' : 'AVAILABLE',
      assignedVehicleId: idx < 3 ? vehicles[idx]._id : undefined,
      completedCollectionsCount: 12 + idx * 3,
      isDemoData: true
    }))
  );

  for (let i = 0; i < 3; i++) {
    vehicles[i].assignedCollectorId = collectors[i]._id;
    await vehicles[i].save();
  }

  // 6. Waste Records over past 14 days for realistic analytics & predictions
  const wasteTypesByColor: Record<'YELLOW' | 'RED' | 'WHITE' | 'BLUE', string[]> = {
    YELLOW: ['Soiled Waste', 'Human Anatomical Waste', 'Expired or Discarded Medicines'],
    RED: ['IV Tubing and Bottles', 'Syringes without Needles', 'Catheters'],
    WHITE: ['Needles', 'Scalpels', 'Syringes with Fixed Needles'],
    BLUE: ['Medicine Vials and Ampoules', 'Broken or Discarded Glassware', 'Metallic Body Implants']
  };

  const wasteRecordsToInsert: unknown[] = [];
  const now = new Date();

  for (let dayOffset = 13; dayOffset >= 0; dayOffset--) {
    const dayDate = new Date(now);
    dayDate.setDate(now.getDate() - dayOffset);
    dayDate.setHours(10, 30, 0, 0);

    for (let hIdx = 0; hIdx < hospitals.length; hIdx++) {
      if ((dayOffset + hIdx) % 2 !== 0 && hIdx > 2) continue;
      const hosp = hospitals[hIdx];
      const colors: ('YELLOW' | 'RED' | 'WHITE' | 'BLUE')[] = ['YELLOW', 'RED', 'WHITE', 'BLUE'];
      const color = colors[(dayOffset + hIdx) % 4];
      const cat = catMap.get(color)!;
      const qty = Number((12 + ((dayOffset * 3 + hIdx * 5) % 28) + (hIdx === 0 && dayOffset === 0 ? 35 : 0)).toFixed(1));
      const dept = departments[hIdx * 3];

      wasteRecordsToInsert.push({
        hospitalId: hosp._id,
        departmentId: dept._id,
        departmentName: dept.name,
        wasteCategoryId: cat._id,
        wasteColor: color,
        wasteType: wasteTypesByColor[color][(dayOffset + hIdx) % 3],
        description: `[DEMO] Daily segregated ${color.toLowerCase()} stream from ${dept.name}`,
        quantityKg: qty,
        generatedAt: dayDate,
        storageLocation: `${dept.floorOrBlock} Bio-Storage Room`,
        classificationSource: 'RULE_BASED',
        humanVerified: true,
        verifiedBy: hospitalAdmin._id,
        verifiedAt: dayDate,
        collectionStatus: dayOffset >= 3 ? 'COLLECTED' : 'STORED',
        createdBy: hospitalAdmin._id,
        isDemoData: true
      });
    }
  }

  const insertedWasteRecords = await WasteRecord.insertMany(wasteRecordsToInsert);

  // 7. Create Collection Requests across lifecycle stages + Consignments + Tracking Events
  const storedRecords = insertedWasteRecords.filter((r) => r.collectionStatus === 'STORED');
  const collectedRecords = insertedWasteRecords.filter((r) => r.collectionStatus === 'COLLECTED');

  const demoSpecs = [
    {
      hospital: hospitals[0],
      records: storedRecords.filter((r) => r.hospitalId.equals(hospitals[0]._id)).slice(0, 1),
      urgency: 'HIGH' as const,
      status: 'PENDING' as const,
      waitingHours: 4
    },
    {
      hospital: hospitals[1],
      records: storedRecords.filter((r) => r.hospitalId.equals(hospitals[1]._id)).slice(0, 1),
      urgency: 'CRITICAL' as const,
      status: 'APPROVED' as const,
      waitingHours: 14
    },
    {
      hospital: hospitals[3],
      records: storedRecords.filter((r) => r.hospitalId.equals(hospitals[3]._id)).slice(0, 1),
      urgency: 'HIGH' as const,
      status: 'APPROVED' as const,
      waitingHours: 8
    },
    {
      hospital: hospitals[4],
      records: storedRecords.filter((r) => r.hospitalId.equals(hospitals[4]._id)).slice(0, 1),
      urgency: 'MEDIUM' as const,
      status: 'APPROVED' as const,
      waitingHours: 6
    },
    {
      hospital: hospitals[2],
      records: storedRecords.filter((r) => r.hospitalId.equals(hospitals[2]._id)).slice(0, 1),
      urgency: 'HIGH' as const,
      status: 'ASSIGNED' as const,
      vehicle: vehicles[0],
      collector: collectors[0],
      facility: facilities[0],
      waitingHours: 5
    },
    {
      hospital: hospitals[5],
      records: storedRecords.filter((r) => r.hospitalId.equals(hospitals[5]._id)).slice(0, 1),
      urgency: 'MEDIUM' as const,
      status: 'IN_TRANSIT' as const,
      vehicle: vehicles[1],
      collector: collectors[1],
      facility: facilities[0],
      waitingHours: 9
    },
    {
      hospital: hospitals[0],
      records: collectedRecords.filter((r) => r.hospitalId.equals(hospitals[0]._id)).slice(0, 1),
      urgency: 'HIGH' as const,
      status: 'DISPOSED' as const,
      vehicle: vehicles[0],
      collector: collectors[0],
      facility: facilities[0],
      waitingHours: 10
    },
    {
      hospital: hospitals[1],
      records: collectedRecords.filter((r) => r.hospitalId.equals(hospitals[1]._id)).slice(0, 1),
      urgency: 'MEDIUM' as const,
      status: 'RECEIVED_AT_FACILITY' as const,
      vehicle: vehicles[1],
      collector: collectors[1],
      facility: facilities[0],
      waitingHours: 11,
      simulateDiscrepancy: true
    }
  ];

  const createdRequests: any[] = [];
  const createdConsignments: any[] = [];

  for (let i = 0; i < demoSpecs.length; i++) {
    const spec = demoSpecs[i];
    if (spec.records.length === 0) continue;
    const estQty = Number(spec.records.reduce((s, r) => s + r.quantityKg, 0).toFixed(2));
    const cats = Array.from(new Set(spec.records.map((r) => r.wasteColor)));
    const prio = calculatePriorityScore({
      urgency: spec.urgency,
      currentStoredKg: spec.hospital.currentStoredKg,
      storageCapacityKg: spec.hospital.storageCapacityKg,
      requestQuantityKg: estQty,
      waitingHours: spec.waitingHours
    });

    const reqCode = `REQ-2026-0000${i + 1}`;
    const trackingId = `BMW-2026-0000${i + 1}`;
    const qrDataUrl = await generateConsignmentQrDataUrl(trackingId);

    const reqDoc = await CollectionRequest.create({
      requestCode: reqCode,
      hospitalId: spec.hospital._id,
      wasteRecordIds: spec.records.map((r) => r._id),
      wasteCategories: cats,
      estimatedQuantityKg: estQty,
      actualCollectedKg:
        ['IN_TRANSIT', 'DISPOSED', 'RECEIVED_AT_FACILITY'].includes(spec.status)
          ? estQty
          : undefined,
      collectionLocation: `${spec.hospital.address} — Main Bio-Bay`,
      preferredWindowStart: new Date(Date.now() + 2 * 3600 * 1000),
      preferredWindowEnd: new Date(Date.now() + 6 * 3600 * 1000),
      urgency: spec.urgency,
      additionalInstructions: 'Verify color-coded double-bag sealing prior to loading.',
      status: spec.status,
      priorityScore: prio.priorityScore,
      priorityLevel: prio.priorityLevel,
      priorityBreakdown: {
        urgencyScore: prio.urgencyScore,
        storageUtilizationScore: prio.storageUtilizationScore,
        quantityScore: prio.quantityScore,
        waitingTimeScore: prio.waitingTimeScore,
        weights: prio.weights,
        reason: prio.reason
      },
      assignedVehicleId: spec.vehicle?._id,
      assignedCollectorId: spec.collector?._id,
      treatmentFacilityId: spec.facility?._id,
      createdBy: hospitalAdmin._id,
      approvedBy: spec.status !== 'PENDING' ? superAdmin._id : undefined,
      approvedAt: spec.status !== 'PENDING' ? new Date() : undefined,
      isDemoData: true
    });

    const receivedKg = spec.simulateDiscrepancy ? Math.max(1, Number((estQty - 5.5).toFixed(2))) : estQty;
    const consignment = await Consignment.create({
      trackingId,
      qrCodeDataUrl: qrDataUrl,
      collectionRequestId: reqDoc._id,
      hospitalId: spec.hospital._id,
      vehicleId: spec.vehicle?._id,
      collectorId: spec.collector?._id,
      treatmentFacilityId: spec.facility?._id,
      wasteCategories: cats,
      hospitalGeneratedKg: estQty,
      collectorConfirmedKg:
        ['IN_TRANSIT', 'DISPOSED', 'RECEIVED_AT_FACILITY'].includes(spec.status)
          ? estQty
          : undefined,
      facilityReceivedKg:
        ['DISPOSED', 'RECEIVED_AT_FACILITY'].includes(spec.status) ? receivedKg : undefined,
      discrepancyDetected: Boolean(spec.simulateDiscrepancy),
      discrepancyDetails: spec.simulateDiscrepancy
        ? `Hospital generated ${estQty} kg vs Facility received ${receivedKg} kg (delta 5.50 kg).`
        : undefined,
      currentStatus: spec.status,
      isDemoData: true
    });

    reqDoc.consignmentId = consignment._id;
    await reqDoc.save();
    createdRequests.push(reqDoc);
    createdConsignments.push(consignment);

    // Update waste records status
    if (spec.status !== 'DISPOSED' && spec.status !== 'RECEIVED_AT_FACILITY') {
      await WasteRecord.updateMany(
        { _id: { $in: spec.records.map((r) => r._id) } },
        { $set: { collectionStatus: 'REQUESTED', collectionRequestId: reqDoc._id } }
      );
    }

    // Tracking timeline events
    const baseTs = Date.now() - spec.waitingHours * 3600 * 1000;
    const evs: unknown[] = [
      {
        consignmentId: consignment._id,
        trackingId,
        eventType: 'WASTE_GENERATED',
        timestamp: new Date(baseTs),
        userId: hospitalAdmin._id,
        organizationId: spec.hospital._id,
        location: spec.hospital.name,
        quantityKg: estQty,
        notes: 'Segregated biomedical waste logged',
        newStatus: 'STORED'
      },
      {
        consignmentId: consignment._id,
        trackingId,
        eventType: 'COLLECTION_REQUESTED',
        timestamp: new Date(baseTs + 15 * 60000),
        userId: hospitalAdmin._id,
        organizationId: spec.hospital._id,
        location: spec.hospital.name,
        quantityKg: estQty,
        notes: prio.reason,
        previousStatus: 'STORED',
        newStatus: 'PENDING'
      }
    ];

    if (spec.status !== 'PENDING') {
      evs.push({
        consignmentId: consignment._id,
        trackingId,
        eventType: 'REQUEST_APPROVED',
        timestamp: new Date(baseTs + 45 * 60000),
        userId: superAdmin._id,
        notes: 'Approved by Super Admin',
        previousStatus: 'PENDING',
        newStatus: 'APPROVED'
      });
    }
    if (spec.vehicle && spec.collector) {
      evs.push({
        consignmentId: consignment._id,
        trackingId,
        eventType: 'VEHICLE_ASSIGNED',
        timestamp: new Date(baseTs + 60 * 60000),
        userId: superAdmin._id,
        notes: `Vehicle ${spec.vehicle.registrationNumber} & Collector ${spec.collector.name} assigned`,
        previousStatus: 'APPROVED',
        newStatus: 'ASSIGNED'
      });
    }
    if (['IN_TRANSIT', 'DISPOSED', 'RECEIVED_AT_FACILITY'].includes(spec.status)) {
      evs.push({
        consignmentId: consignment._id,
        trackingId,
        eventType: 'COLLECTION_CONFIRMED',
        timestamp: new Date(baseTs + 120 * 60000),
        userId: collectorUser1._id,
        quantityKg: estQty,
        notes: `Collected ${estQty} kg`,
        previousStatus: 'COLLECTOR_EN_ROUTE',
        newStatus: 'COLLECTED'
      });
      evs.push({
        consignmentId: consignment._id,
        trackingId,
        eventType: 'TRANSPORTATION_STARTED',
        timestamp: new Date(baseTs + 130 * 60000),
        userId: collectorUser1._id,
        notes: 'In transit to CBWTF',
        previousStatus: 'COLLECTED',
        newStatus: 'IN_TRANSIT'
      });
    }
    if (['DISPOSED', 'RECEIVED_AT_FACILITY'].includes(spec.status)) {
      evs.push({
        consignmentId: consignment._id,
        trackingId,
        eventType: 'TREATMENT_FACILITY_RECEIVED',
        timestamp: new Date(baseTs + 180 * 60000),
        userId: facilityOperator._id,
        organizationId: facilities[0]._id,
        quantityKg: receivedKg,
        notes: `Facility received ${receivedKg} kg`,
        previousStatus: 'IN_TRANSIT',
        newStatus: 'RECEIVED_AT_FACILITY'
      });

      await TreatmentRecord.create({
        consignmentId: consignment._id,
        trackingId,
        treatmentFacilityId: facilities[0]._id,
        operatorId: facilityOperator._id,
        receivedQuantityKg: receivedKg,
        discrepancyReported: Boolean(spec.simulateDiscrepancy),
        discrepancyNote: consignment.discrepancyDetails,
        treatmentMethod: spec.status === 'DISPOSED' ? 'INCINERATION' : undefined,
        treatmentStartTime: spec.status === 'DISPOSED' ? new Date(baseTs + 200 * 60000) : undefined,
        treatmentCompletionTime: spec.status === 'DISPOSED' ? new Date(baseTs + 260 * 60000) : undefined,
        disposalMethod: spec.status === 'DISPOSED' ? 'Secured Ash Landfill Cell A-2' : undefined,
        disposalLocation: spec.status === 'DISPOSED' ? 'Manali Eco-Park Cell A-2' : undefined,
        disposalRecordedAt: spec.status === 'DISPOSED' ? new Date(baseTs + 300 * 60000) : undefined,
        status: spec.status === 'DISPOSED' ? 'DISPOSED' : 'RECEIVED',
        isDemoData: true
      });
    }
    if (spec.status === 'DISPOSED') {
      evs.push(
        {
          consignmentId: consignment._id,
          trackingId,
          eventType: 'TREATMENT_COMPLETED',
          timestamp: new Date(baseTs + 260 * 60000),
          userId: facilityOperator._id,
          notes: 'Incineration batch completed',
          previousStatus: 'TREATMENT_IN_PROGRESS',
          newStatus: 'TREATMENT_COMPLETED'
        },
        {
          consignmentId: consignment._id,
          trackingId,
          eventType: 'FINAL_DISPOSAL_RECORDED',
          timestamp: new Date(baseTs + 300 * 60000),
          userId: facilityOperator._id,
          location: 'Manali Eco-Park Cell A-2',
          notes: 'Final disposal logged',
          previousStatus: 'TREATMENT_COMPLETED',
          newStatus: 'DISPOSED'
        }
      );
    }

    await TrackingEvent.insertMany(evs);
  }

  // 8. Seed a pre-computed optimized route for demonstration
  const approvedReqs = createdRequests.filter((r) =>
    ['APPROVED', 'ASSIGNED'].includes(r.status)
  );
  if (approvedReqs.length >= 2) {
    const stops = approvedReqs.map((r) => {
      const hosp = hospitals.find((h) => h._id.equals(r.hospitalId))!;
      return {
        id: r._id.toString(),
        label: hosp.name,
        latitude: hosp.latitude,
        longitude: hosp.longitude,
        requestId: r._id.toString(),
        hospitalId: hosp._id.toString(),
        quantityKg: r.estimatedQuantityKg,
        priorityScore: r.priorityScore
      };
    });

    const opt = await optimizeCollectionRoute(
      {
        id: 'depot',
        label: vehicles[0].depotLocation.label,
        latitude: vehicles[0].depotLocation.latitude,
        longitude: vehicles[0].depotLocation.longitude
      },
      stops,
      {
        id: facilities[0]._id.toString(),
        label: facilities[0].name,
        latitude: facilities[0].latitude,
        longitude: facilities[0].longitude
      },
      false
    );

    const routeDoc = await Route.create({
      routeCode: 'RT-2026-0001',
      vehicleId: vehicles[0]._id,
      collectorId: collectors[0]._id,
      treatmentFacilityId: facilities[0]._id,
      depot: vehicles[0].depotLocation,
      stops: opt.orderedStops.map((s, idx) => ({
        sequence: idx + 1,
        requestId: s.requestId,
        hospitalId: s.hospitalId,
        hospitalName: s.label,
        latitude: s.latitude,
        longitude: s.longitude,
        expectedQuantityKg: s.quantityKg,
        priorityScore: s.priorityScore,
        status: 'PENDING'
      })),
      totalLoadKg: Number(
        approvedReqs.reduce((s, r) => s + r.estimatedQuantityKg, 0).toFixed(2)
      ),
      originalDistanceKm: opt.originalDistanceKm,
      optimizedDistanceKm: opt.optimizedDistanceKm,
      distanceReductionPct: opt.distanceReductionPct,
      estimatedDurationMin: opt.estimatedDurationMin,
      distanceMethod: opt.distanceMethod,
      geometryCoordinates: opt.geometryCoordinates,
      unservedRequestIds: [],
      status: 'PLANNED',
      isDemoData: true
    });

    collectors[0].activeRouteId = routeDoc._id;
    await collectors[0].save();
  }

  // 9. Seed Notifications, AuditLogs, AnomalyAlerts, and Predictions
  await Notification.insertMany([
    {
      recipientRole: 'SUPER_ADMIN',
      type: 'NEW_COLLECTION_REQUEST',
      title: 'High Priority Request Pending',
      message: `${hospitals[1].name} has an APPROVED CRITICAL request awaiting vehicle dispatch.`,
      relatedEntityType: 'CollectionRequest'
    },
    {
      recipientUserId: collectorUser1._id,
      type: 'COLLECTOR_ASSIGNED',
      title: 'Route RT-2026-0001 Ready',
      message: 'Your optimized Chennai pickup route is ready in Collector Dashboard.',
      relatedEntityType: 'Route'
    },
    {
      recipientRole: 'SUPER_ADMIN',
      type: 'DISCREPANCY_DETECTED',
      title: 'Weight Discrepancy Flagged (BMW-2026-00008)',
      message: '5.50 kg difference detected between hospital dispatch and facility receipt. Review required.',
      relatedEntityType: 'Consignment'
    }
  ]);

  await AnomalyAlert.insertMany([
    {
      alertType: 'WEIGHT_DISCREPANCY',
      severity: 'HIGH',
      hospitalId: hospitals[1]._id,
      summary:
        'Consignment BMW-2026-00008 shows a 5.5 kg variance between collected weight and facility scale weight (flagged for authorized review).',
      metricValue: 18.5,
      baselineValue: 24.0,
      status: 'OPEN'
    },
    {
      alertType: 'COLLECTION_DELAY',
      severity: 'MEDIUM',
      hospitalId: hospitals[1]._id,
      summary: 'Collection request REQ-2026-00002 exceeded 12-hour dispatch SLA window.',
      metricValue: 14.0,
      baselineValue: 12.0,
      status: 'OPEN'
    }
  ]);

  const dailyAgg = await WasteRecord.aggregate([
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$generatedAt' } },
        actualKg: { $sum: '$quantityKg' }
      }
    },
    { $sort: { _id: 1 } }
  ]);
  const forecast = forecastWasteGeneration(
    dailyAgg.map((d) => ({ date: String(d._id), actualKg: Number(d.actualKg.toFixed(2)) })),
    7
  );
  await Prediction.create({
    hospitalName: 'All Hospitals (System-wide)',
    method: 'MOVING_AVERAGE_LINEAR_REGRESSION',
    horizonDays: 7,
    historicalPoints: forecast.historicalPoints,
    predictedPoints: forecast.predictedPoints,
    isEstimate: true
  });

  await AuditLog.create({
    actorId: superAdmin._id,
    actorEmail: superAdmin.email,
    actorRole: superAdmin.role,
    action: 'DEMO_SEED_INITIALIZED',
    resourceType: 'System',
    details: { hospitals: hospitals.length, vehicles: vehicles.length, facilities: facilities.length }
  });

  console.log('✅ Demo database seeded successfully with fictional Chennai dataset!');
  console.log('Demo Accounts (Password for all: Demo@1234):');
  console.log('  SUPER_ADMIN:        admin@biotrackrx.demo');
  console.log('  HOSPITAL_ADMIN:     hospital@biotrackrx.demo');
  console.log('  COLLECTION_AGENT:   collector@biotrackrx.demo');
  console.log('  TREATMENT_OPERATOR: facility@biotrackrx.demo');
};

if (require.main === module) {
  const isReset = process.argv.includes('--reset') || true;
  connectDatabase()
    .then(() => seedDatabase(isReset))
    .then(() => disconnectDatabase())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

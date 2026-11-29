import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6)
});

export const forgotPasswordSchema = z.object({
  email: z.string().email()
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(8).regex(/[A-Z]/, 'Must contain uppercase').regex(/[0-9]/, 'Must contain number')
});

export const registerUserSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8),
  role: z.enum(['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'COLLECTION_AGENT', 'TREATMENT_OPERATOR']),
  organizationId: z.string().optional(),
  organizationType: z.enum(['HOSPITAL', 'TREATMENT_FACILITY', 'SYSTEM']).optional(),
  phone: z.string().optional()
});

export const hospitalSchema = z.object({
  name: z.string().min(2),
  registrationId: z.string().min(2),
  address: z.string().min(3),
  city: z.string().default('Chennai'),
  state: z.string().default('Tamil Nadu'),
  pinCode: z.string().min(4),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  contactPerson: z.string().min(2),
  contactPhone: z.string().min(6),
  contactEmail: z.string().email(),
  hospitalType: z.enum(['MULTI_SPECIALTY', 'GENERAL', 'CLINIC', 'DIAGNOSTIC', 'TEACHING']),
  storageCapacityKg: z.number().positive(),
  verificationStatus: z.enum(['PENDING', 'VERIFIED', 'SUSPENDED']).optional()
});

export const departmentSchema = z.object({
  hospitalId: z.string().min(1),
  name: z.string().min(2),
  code: z.string().min(2),
  floorOrBlock: z.string().optional(),
  headOfDepartment: z.string().optional(),
  contactExtension: z.string().optional()
});

export const wasteRecordSchema = z.object({
  hospitalId: z.string().optional(),
  departmentId: z.string().optional(),
  departmentName: z.string().min(1),
  wasteColor: z.enum(['YELLOW', 'RED', 'WHITE', 'BLUE']),
  wasteType: z.string().min(2),
  description: z.string().optional(),
  quantityKg: z.number().positive('Quantity must be greater than 0 kg'),
  generatedAt: z.string().datetime().or(z.string().min(4)),
  storageLocation: z.string().min(2),
  notes: z.string().optional(),
  classificationSource: z
    .enum(['RULE_BASED', 'AI_ASSISTED_EXPERIMENTAL', 'MANUAL'])
    .default('RULE_BASED'),
  aiPredictedCategory: z.enum(['YELLOW', 'RED', 'WHITE', 'BLUE']).optional(),
  aiConfidence: z.number().min(0).max(1).optional(),
  humanVerified: z.boolean().default(true)
});

export const createCollectionRequestSchema = z.object({
  hospitalId: z.string().optional(),
  wasteRecordIds: z.array(z.string().min(1)).min(1),
  collectionLocation: z.string().min(2),
  preferredWindowStart: z.string().min(4),
  preferredWindowEnd: z.string().min(4),
  urgency: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']),
  additionalInstructions: z.string().optional()
});

export const assignRequestSchema = z.object({
  vehicleId: z.string().min(1),
  collectorId: z.string().min(1),
  treatmentFacilityId: z.string().optional(),
  overrideReason: z.string().optional()
});

export const vehicleSchema = z.object({
  registrationNumber: z.string().min(4),
  vehicleType: z.string().min(2),
  maxPayloadKg: z.number().min(50),
  compatibleCategories: z.array(z.enum(['YELLOW', 'RED', 'WHITE', 'BLUE'])).min(1),
  depotLocation: z.object({
    label: z.string().min(2),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180)
  })
});

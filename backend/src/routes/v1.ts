import { Router } from 'express';
import * as authCtrl from '../controllers/authController';
import * as hospCtrl from '../controllers/hospitalController';
import * as wasteCtrl from '../controllers/wasteController';
import * as collCtrl from '../controllers/collectionController';
import * as routeCtrl from '../controllers/routeController';
import * as trackCtrl from '../controllers/trackingController';
import * as treatCtrl from '../controllers/treatmentController';
import * as analyticsCtrl from '../controllers/analyticsController';
import * as intelCtrl from '../controllers/intelligenceController';
import { authenticate, authorize } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { uploadEvidence } from '../middleware/upload';
import {
  assignRequestSchema,
  createCollectionRequestSchema,
  departmentSchema,
  forgotPasswordSchema,
  hospitalSchema,
  loginSchema,
  registerUserSchema,
  resetPasswordSchema,
  vehicleSchema,
  wasteRecordSchema
} from '../validators/schemas';

const router = Router();

/**
 * @openapi
 * /auth/login:
 *   post:
 *     summary: Authenticate user and return JWT
 *     tags: [Auth]
 */
router.post('/auth/login', validateBody(loginSchema), authCtrl.login);
router.post('/auth/forgot-password', validateBody(forgotPasswordSchema), authCtrl.forgotPassword);
router.post('/auth/reset-password', validateBody(resetPasswordSchema), authCtrl.resetPassword);
router.get('/auth/me', authenticate, authCtrl.getMe);

// Users
router.get('/users', authenticate, authorize('SUPER_ADMIN'), authCtrl.listUsers);
router.post('/users', authenticate, authorize('SUPER_ADMIN'), validateBody(registerUserSchema), authCtrl.createUser);
router.patch('/users/:id/toggle-status', authenticate, authorize('SUPER_ADMIN'), authCtrl.toggleUserStatus);

// Hospitals & Departments
router.get('/hospitals', authenticate, hospCtrl.listHospitals);
router.get('/hospitals/:id', authenticate, hospCtrl.getHospitalById);
router.post('/hospitals', authenticate, authorize('SUPER_ADMIN'), validateBody(hospitalSchema), hospCtrl.createHospital);
router.put('/hospitals/:id', authenticate, authorize('SUPER_ADMIN', 'HOSPITAL_ADMIN'), hospCtrl.updateHospital);
router.get('/departments', authenticate, hospCtrl.listDepartments);
router.post('/departments', authenticate, authorize('SUPER_ADMIN', 'HOSPITAL_ADMIN'), validateBody(departmentSchema), hospCtrl.createDepartment);

// Waste Categories & Classification
router.get('/waste-categories', authenticate, wasteCtrl.listWasteCategories);
router.patch('/waste-categories/:id', authenticate, authorize('SUPER_ADMIN'), wasteCtrl.updateWasteCategory);
router.post('/classification/rule-based', authenticate, wasteCtrl.classifyRuleBased);
router.post('/classification/ai-experimental', authenticate, uploadEvidence.single('image'), wasteCtrl.classifyAiExperimental);

// Waste Records
router.get('/waste-records', authenticate, authorize('SUPER_ADMIN', 'HOSPITAL_ADMIN'), wasteCtrl.listWasteRecords);
router.post('/waste-records', authenticate, authorize('SUPER_ADMIN', 'HOSPITAL_ADMIN'), validateBody(wasteRecordSchema), wasteCtrl.createWasteRecord);
router.get('/waste-records/stats', authenticate, authorize('SUPER_ADMIN', 'HOSPITAL_ADMIN'), wasteCtrl.getWasteStats);

// Collection Requests
router.get('/collection-requests', authenticate, collCtrl.listCollectionRequests);
router.post('/collection-requests', authenticate, authorize('SUPER_ADMIN', 'HOSPITAL_ADMIN'), validateBody(createCollectionRequestSchema), collCtrl.createCollectionRequest);
router.patch('/collection-requests/:id/approve', authenticate, authorize('SUPER_ADMIN'), collCtrl.approveCollectionRequest);
router.patch('/collection-requests/:id/cancel', authenticate, authorize('SUPER_ADMIN', 'HOSPITAL_ADMIN'), collCtrl.cancelCollectionRequest);
router.patch('/collection-requests/:id/en-route', authenticate, authorize('SUPER_ADMIN', 'COLLECTION_AGENT'), collCtrl.markCollectorEnRoute);
router.patch('/collection-requests/:id/collect', authenticate, authorize('SUPER_ADMIN', 'COLLECTION_AGENT'), uploadEvidence.single('evidence'), collCtrl.confirmWasteCollection);
router.patch('/collection-requests/:id/transit', authenticate, authorize('SUPER_ADMIN', 'COLLECTION_AGENT'), collCtrl.startTransit);

// Vehicles, Collectors & Assignments
router.get('/vehicles', authenticate, collCtrl.listVehicles);
router.post('/vehicles', authenticate, authorize('SUPER_ADMIN'), validateBody(vehicleSchema), collCtrl.createVehicle);
router.get('/collectors', authenticate, collCtrl.listCollectors);
router.get('/assignments/recommendations/:id', authenticate, authorize('SUPER_ADMIN'), collCtrl.getAssignmentRecommendations);
router.post('/assignments/:id', authenticate, authorize('SUPER_ADMIN'), validateBody(assignRequestSchema), collCtrl.assignCollectionRequest);

// Routes & Optimization
router.get('/routes', authenticate, routeCtrl.listRoutes);
router.post('/routes/optimize', authenticate, authorize('SUPER_ADMIN'), routeCtrl.generateOptimizedRoute);
router.post('/routes/:id/simulate-step', authenticate, authorize('SUPER_ADMIN', 'COLLECTION_AGENT'), routeCtrl.simulateVehicleStep);

// Consignments & QR Traceability
router.get('/consignments', authenticate, trackCtrl.listConsignments);
router.patch('/consignments/:id/review-discrepancy', authenticate, authorize('SUPER_ADMIN', 'TREATMENT_OPERATOR'), trackCtrl.reviewDiscrepancy);
router.get('/tracking/:trackingId', authenticate, trackCtrl.getTrackingTimeline);

// Treatment Facilities & Treatments
router.get('/treatment-facilities', authenticate, treatCtrl.listTreatmentFacilities);
router.post('/treatment-facilities', authenticate, authorize('SUPER_ADMIN'), treatCtrl.createTreatmentFacility);
router.get('/treatments/incoming', authenticate, authorize('SUPER_ADMIN', 'TREATMENT_OPERATOR'), treatCtrl.listIncomingConsignments);
router.get('/treatments', authenticate, authorize('SUPER_ADMIN', 'TREATMENT_OPERATOR', 'HOSPITAL_ADMIN'), treatCtrl.listTreatmentRecords);
router.post('/treatments/receive', authenticate, authorize('SUPER_ADMIN', 'TREATMENT_OPERATOR'), treatCtrl.confirmReceipt);
router.patch('/treatments/:id/lifecycle', authenticate, authorize('SUPER_ADMIN', 'TREATMENT_OPERATOR'), treatCtrl.updateTreatmentStatus);

// Analytics, Notifications, Audit Logs
router.get('/analytics/dashboard', authenticate, analyticsCtrl.getDashboardAnalytics);
router.get('/analytics/export/csv', authenticate, authorize('SUPER_ADMIN', 'HOSPITAL_ADMIN'), analyticsCtrl.exportWasteCsv);
router.get('/notifications', authenticate, analyticsCtrl.listNotifications);
router.patch('/notifications/:id/read', authenticate, analyticsCtrl.markNotificationRead);
router.get('/audit-logs', authenticate, authorize('SUPER_ADMIN'), analyticsCtrl.listAuditLogs);

// Intelligence: Predictions, Anomalies, Recommendations
router.get('/predictions', authenticate, authorize('SUPER_ADMIN', 'HOSPITAL_ADMIN'), intelCtrl.getWastePredictions);
router.get('/anomalies', authenticate, authorize('SUPER_ADMIN', 'HOSPITAL_ADMIN'), intelCtrl.listAnomalyAlerts);
router.post('/anomalies/scan', authenticate, authorize('SUPER_ADMIN'), intelCtrl.runAnomalyDetectionScan);
router.patch('/anomalies/:id/review', authenticate, authorize('SUPER_ADMIN'), intelCtrl.reviewAnomalyAlert);
router.get('/recommendations/collection', authenticate, authorize('SUPER_ADMIN'), intelCtrl.getCollectionRecommendations);

export default router;

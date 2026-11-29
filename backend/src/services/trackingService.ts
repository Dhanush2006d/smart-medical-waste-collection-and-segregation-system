import QRCode from 'qrcode';
import mongoose from 'mongoose';
import { Consignment, IConsignment } from '../models/Consignment';
import { TrackingEvent, TrackingEventType } from '../models/TrackingEvent';
import { WasteColorCode } from '../models/WasteCategory';
import { RequestStatus } from '../models/CollectionRequest';
import { emitRealtimeEvent } from '../sockets/socketManager';

export const generateNextTrackingId = async (): Promise<string> => {
  const year = new Date().getFullYear();
  const prefix = `BMW-${year}-`;
  const latest = await Consignment.findOne({ trackingId: { $regex: `^${prefix}` } })
    .sort({ trackingId: -1 })
    .lean();

  let nextSeq = 1;
  if (latest?.trackingId) {
    const parts = latest.trackingId.split('-');
    const parsed = Number(parts[2]);
    if (!Number.isNaN(parsed)) {
      nextSeq = parsed + 1;
    }
  }
  return `${prefix}${String(nextSeq).padStart(5, '0')}`;
};

export const generateConsignmentQrDataUrl = async (trackingId: string): Promise<string> => {
  // Encodes a structured JSON payload + tracking ID for authenticated scanner lookup
  const payload = JSON.stringify({
    system: 'BIOTRACKRX',
    trackingId,
    path: `/tracking/${trackingId}`
  });
  return QRCode.toDataURL(payload, { width: 280, margin: 2 });
};

export const createConsignmentForRequest = async (params: {
  collectionRequestId: string;
  hospitalId: string;
  wasteCategories: WasteColorCode[];
  hospitalGeneratedKg: number;
  currentStatus: RequestStatus;
  isDemoData?: boolean;
}): Promise<IConsignment> => {
  const trackingId = await generateNextTrackingId();
  const qrCodeDataUrl = await generateConsignmentQrDataUrl(trackingId);

  return Consignment.create({
    trackingId,
    qrCodeDataUrl,
    collectionRequestId: new mongoose.Types.ObjectId(params.collectionRequestId),
    hospitalId: new mongoose.Types.ObjectId(params.hospitalId),
    wasteCategories: params.wasteCategories,
    hospitalGeneratedKg: params.hospitalGeneratedKg,
    currentStatus: params.currentStatus,
    isDemoData: Boolean(params.isDemoData)
  });
};

export const appendTrackingEvent = async (params: {
  consignmentId: string;
  trackingId: string;
  eventType: TrackingEventType;
  userId: string;
  organizationId?: string;
  location?: string;
  latitude?: number;
  longitude?: number;
  isSimulatedLocation?: boolean;
  quantityKg?: number;
  notes?: string;
  evidenceReference?: string;
  previousStatus?: string;
  newStatus: string;
}) => {
  const event = await TrackingEvent.create({
    consignmentId: new mongoose.Types.ObjectId(params.consignmentId),
    trackingId: params.trackingId,
    eventType: params.eventType,
    timestamp: new Date(),
    userId: new mongoose.Types.ObjectId(params.userId),
    organizationId: params.organizationId
      ? new mongoose.Types.ObjectId(params.organizationId)
      : undefined,
    location: params.location,
    latitude: params.latitude,
    longitude: params.longitude,
    isSimulatedLocation: Boolean(params.isSimulatedLocation),
    quantityKg: params.quantityKg,
    notes: params.notes,
    evidenceReference: params.evidenceReference,
    previousStatus: params.previousStatus,
    newStatus: params.newStatus
  });

  emitRealtimeEvent('tracking:event', event.toObject());
  return event;
};

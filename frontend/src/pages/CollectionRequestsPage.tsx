import React, { useEffect, useState } from 'react';
import { Check, ClipboardCheck, Plus, Truck, XCircle } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { CollectionRequest, WasteRecord } from '../types';
import {
  Card,
  LoadingState,
  Modal,
  PageSection,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  WasteColorBadge,
  useToast
} from '../components/UI';

export const CollectionRequestsPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [requests, setRequests] = useState<CollectionRequest[]>([]);
  const [storedWaste, setStoredWaste] = useState<WasteRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  // Create request form
  const [selectedWasteIds, setSelectedWasteIds] = useState<string[]>([]);
  const [urgency, setUrgency] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('HIGH');
  const [collectionLocation, setCollectionLocation] = useState('Main Hospital Bio-Storage Bay');
  const [instructions, setInstructions] = useState('');

  // Assign modal
  const [assignTarget, setAssignTarget] = useState<CollectionRequest | null>(null);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [overrideReason, setOverrideReason] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [reqRes, wasteRes] = await Promise.all([
        api.get('/collection-requests', {
          params: { status: statusFilter || undefined, limit: 30 }
        }),
        api.get('/waste-records', { params: { collectionStatus: 'STORED', limit: 30 } })
      ]);
      setRequests(reqRes.data.data.items || []);
      setStoredWaste(wasteRes.data.data.items || []);
    } catch {
      showToast('Failed to load collection requests', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedWasteIds.length === 0) {
      showToast('Select at least one verified stored waste record', 'error');
      return;
    }
    try {
      const now = new Date();
      const end = new Date(now.getTime() + 4 * 3600 * 1000);
      await api.post('/collection-requests', {
        wasteRecordIds: selectedWasteIds,
        collectionLocation,
        preferredWindowStart: now.toISOString(),
        preferredWindowEnd: end.toISOString(),
        urgency,
        additionalInstructions: instructions
      });
      showToast('Collection request & consignment QR created');
      setCreateOpen(false);
      setSelectedWasteIds([]);
      loadData();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Request creation failed';
      showToast(msg, 'error');
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await api.patch(`/collection-requests/${id}/approve`);
      showToast('Collection request approved');
      loadData();
    } catch {
      showToast('Approval failed', 'error');
    }
  };

  const handleCancel = async (id: string) => {
    try {
      await api.patch(`/collection-requests/${id}/cancel`, { reason: 'Cancelled via dashboard' });
      showToast('Request cancelled');
      loadData();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Cancel failed';
      showToast(msg, 'error');
    }
  };

  const openAssignModal = async (reqDoc: CollectionRequest) => {
    setAssignTarget(reqDoc);
    try {
      const res = await api.get(`/assignments/recommendations/${reqDoc._id}`);
      setRecommendations(res.data.data || []);
    } catch {
      showToast('Failed to compute vehicle recommendations', 'error');
    }
  };

  const handleAssign = async (vehicleId: string, collectorId: string) => {
    if (!assignTarget) return;
    try {
      await api.post(`/assignments/${assignTarget._id}`, {
        vehicleId,
        collectorId,
        overrideReason: overrideReason || undefined
      });
      showToast('Vehicle and collector assigned');
      setAssignTarget(null);
      setOverrideReason('');
      loadData();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Assignment rejected';
      showToast(msg, 'error');
    }
  };

  if (loading) return <LoadingState />;

  return (
    <PageSection>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 text-center md:text-left">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-white flex items-center justify-center md:justify-start gap-2">
            <ClipboardCheck className="h-6 w-6 text-[#E50914]" />
            <span>Smart Collection Requests</span>
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Priority Score = 0.35(Urgency) + 0.30(Storage) + 0.20(Quantity) + 0.15(Wait Time)
          </p>
        </div>
        {(user?.role === 'HOSPITAL_ADMIN' || user?.role === 'SUPER_ADMIN') && (
          <PrimaryButton onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            <span>New Collection Request</span>
          </PrimaryButton>
        )}
      </div>

      <Card className="mb-8">
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <label className="text-xs font-semibold text-[#A1A1AA]">Filter by Status:</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-64 rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2 text-sm text-white"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="APPROVED">APPROVED</option>
            <option value="ASSIGNED">ASSIGNED</option>
            <option value="COLLECTOR_EN_ROUTE">COLLECTOR EN ROUTE</option>
            <option value="COLLECTED">COLLECTED</option>
            <option value="IN_TRANSIT">IN TRANSIT</option>
            <option value="RECEIVED_AT_FACILITY">RECEIVED AT FACILITY</option>
            <option value="DISPOSED">DISPOSED</option>
          </select>
        </div>
      </Card>

      <div className="space-y-6">
        {requests.map((r) => (
          <Card key={r._id} className="space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-white">{r.requestCode}</span>
                  {r.consignmentId?.trackingId && (
                    <span className="rounded-lg bg-[#0F0F0F] border border-white/15 px-2 py-0.5 font-mono text-xs text-[#E50914]">
                      {r.consignmentId.trackingId}
                    </span>
                  )}
                  <StatusBadge status={r.status} />
                  <StatusBadge status={r.priorityLevel} />
                </div>
                <p className="text-sm font-semibold text-white mt-2">{r.hospitalId?.name}</p>
                <p className="text-xs text-[#A1A1AA]">{r.collectionLocation}</p>
              </div>

              <div className="text-left md:text-right">
                <p className="text-xl font-bold text-white">{r.estimatedQuantityKg} kg</p>
                <p className="text-xs text-[#FACC15] font-semibold">
                  Priority Score: {r.priorityScore} / 100
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {r.wasteCategories.map((c) => (
                <WasteColorBadge key={c} color={c} />
              ))}
            </div>

            <p className="text-xs text-[#A1A1AA] rounded-xl bg-[#0F0F0F] border border-white/10 p-3">
              {r.priorityBreakdown?.reason}
            </p>

            {r.assignedVehicleId && (
              <p className="text-xs text-[#10B981]">
                Assigned Vehicle: {r.assignedVehicleId.registrationNumber} • Collector:{' '}
                {r.assignedCollectorId?.name} ({r.assignedCollectorId?.employeeCode})
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              {user?.role === 'SUPER_ADMIN' && r.status === 'PENDING' && (
                <PrimaryButton onClick={() => handleApprove(r._id)}>
                  <Check className="h-4 w-4" />
                  <span>Approve Request</span>
                </PrimaryButton>
              )}
              {user?.role === 'SUPER_ADMIN' && r.status === 'APPROVED' && (
                <PrimaryButton onClick={() => openAssignModal(r)}>
                  <Truck className="h-4 w-4" />
                  <span>Assign Vehicle &amp; Collector</span>
                </PrimaryButton>
              )}
              {((user?.role === 'HOSPITAL_ADMIN' && r.status === 'PENDING') ||
                (user?.role === 'SUPER_ADMIN' &&
                  ['PENDING', 'APPROVED', 'ASSIGNED'].includes(r.status))) && (
                <SecondaryButton onClick={() => handleCancel(r._id)}>
                  <XCircle className="h-4 w-4 text-[#E50914]" />
                  <span>Cancel</span>
                </SecondaryButton>
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* Create Request Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Biomedical Collection Request"
      >
        <form onSubmit={handleCreateRequest} className="space-y-4">
          <div>
            <label className="block text-xs text-[#A1A1AA] mb-2">
              Select Verified Stored Waste Records ({storedWaste.length} available)
            </label>
            <div className="max-h-48 overflow-y-auto space-y-2 rounded-xl border border-white/15 bg-[#0F0F0F] p-3">
              {storedWaste.length === 0 ? (
                <p className="text-xs text-[#A1A1AA]">
                  No unrequested STORED waste records found. Log waste first.
                </p>
              ) : (
                storedWaste.map((w) => (
                  <label key={w._id} className="flex items-center justify-between text-xs cursor-pointer p-1.5 hover:bg-white/5 rounded-lg">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedWasteIds.includes(w._id)}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedWasteIds([...selectedWasteIds, w._id]);
                          else setSelectedWasteIds(selectedWasteIds.filter((id) => id !== w._id));
                        }}
                        className="accent-[#E50914]"
                      />
                      <WasteColorBadge color={w.wasteColor} />
                      <span className="text-white">{w.wasteType}</span>
                    </span>
                    <span className="font-semibold text-white">{w.quantityKg} kg</span>
                  </label>
                ))
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1">Pickup Bay / Location</label>
            <input
              required
              value={collectionLocation}
              onChange={(e) => setCollectionLocation(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1">Urgency</label>
            <select
              value={urgency}
              onChange={(e) => setUrgency(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL')}
              className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2 text-sm text-white"
            >
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="CRITICAL">CRITICAL</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1">Additional Instructions</label>
            <input
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Gate entry code or cold-storage notes..."
              className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2 text-sm text-white"
            />
          </div>

          <PrimaryButton type="submit">Submit Collection Request</PrimaryButton>
        </form>
      </Modal>

      {/* Assignment Modal */}
      <Modal
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title={`Smart Vehicle Assignment: ${assignTarget?.requestCode || ''}`}
      >
        <div className="space-y-4">
          <input
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
            placeholder="Optional override reason (logged to AuditLog if non-top vehicle chosen)"
            className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2 text-xs text-white"
          />

          <div className="space-y-3">
            {recommendations.map((rec, idx) => (
              <div
                key={rec.vehicleId}
                className={`rounded-xl border p-4 space-y-2 ${
                  rec.eligible
                    ? 'border-[#10B981]/40 bg-[#0F0F0F]'
                    : 'border-white/10 bg-[#0F0F0F]/50 opacity-70'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">
                    {idx === 0 && rec.eligible ? '★ Recommended: ' : ''}
                    {rec.registrationNumber}
                  </span>
                  <span className="text-xs font-semibold text-[#FACC15]">
                    Score: {rec.score}
                  </span>
                </div>
                <p className="text-xs text-[#A1A1AA]">{rec.explanation}</p>
                {rec.eligible && rec.collectorId && (
                  <PrimaryButton
                    onClick={() => handleAssign(rec.vehicleId, rec.collectorId)}
                  >
                    Assign {rec.registrationNumber} ({rec.collectorName})
                  </PrimaryButton>
                )}
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </PageSection>
  );
};

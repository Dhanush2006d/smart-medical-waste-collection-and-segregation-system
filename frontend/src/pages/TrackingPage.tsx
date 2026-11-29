import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, CheckCircle2, QrCode, Search, ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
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

export const TrackingPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const [consignments, setConsignments] = useState<any[]>([]);
  const [queryId, setQueryId] = useState(searchParams.get('id') || '');
  const [timelineData, setTimelineData] = useState<{ consignment: any; events: any[] } | null>(null);
  const [qrModal, setQrModal] = useState<any | null>(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [loading, setLoading] = useState(true);

  const loadConsignments = async () => {
    try {
      const res = await api.get('/consignments', { params: { limit: 30 } });
      const items = res.data.data.items || [];
      setConsignments(items);
      if (queryId) {
        await fetchTimeline(queryId);
      } else if (items.length > 0 && !timelineData) {
        await fetchTimeline(items[0].trackingId);
      }
    } catch {
      showToast('Failed to load consignments', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchTimeline = async (trackingId: string) => {
    if (!trackingId.trim()) return;
    try {
      const res = await api.get(`/tracking/${trackingId.trim()}`);
      setTimelineData(res.data.data);
      setQueryId(res.data.data.consignment.trackingId);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Tracking ID not found';
      showToast(msg, 'error');
    }
  };

  useEffect(() => {
    loadConsignments();
  }, []);

  const handleReviewDiscrepancy = async (consignmentId: string) => {
    if (!resolutionNote.trim()) {
      showToast('Enter an authorized review note', 'error');
      return;
    }
    try {
      await api.patch(`/consignments/${consignmentId}/review-discrepancy`, { resolutionNote });
      showToast('Discrepancy review appended to immutable tracking ledger');
      setResolutionNote('');
      if (timelineData?.consignment?.trackingId) {
        fetchTimeline(timelineData.consignment.trackingId);
      }
      loadConsignments();
    } catch {
      showToast('Review update failed', 'error');
    }
  };

  if (loading) return <LoadingState />;

  return (
    <PageSection>
      <div className="mb-8 text-center md:text-left">
        <h1 className="text-2xl md:text-3xl font-bold text-white flex items-center justify-center md:justify-start gap-2">
          <QrCode className="h-6 w-6 text-[#E50914]" />
          <span>Digital Waste Traceability &amp; QR Ledger</span>
        </h1>
        <p className="text-sm text-[#A1A1AA] mt-1">
          Append-only consignment event log. Corrections always create new auditable events.
        </p>
      </div>

      {/* Lookup Bar */}
      <Card className="mb-8">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchTimeline(queryId);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#A1A1AA] absolute left-3.5 top-3" />
            <input
              value={queryId}
              onChange={(e) => setQueryId(e.target.value)}
              placeholder="Scan or enter Consignment Tracking ID (e.g., BMW-2026-00001)..."
              className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] pl-10 pr-4 py-2.5 text-sm text-white font-mono"
            />
          </div>
          <PrimaryButton type="submit">Track Consignment</PrimaryButton>
        </form>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Consignment Selector */}
        <Card className="space-y-3">
          <h2 className="text-base font-bold text-white">Recent Consignments</h2>
          <div className="space-y-2 max-h-[540px] overflow-y-auto">
            {consignments.map((c) => (
              <div
                key={c._id}
                onClick={() => fetchTimeline(c.trackingId)}
                className={`rounded-xl border p-3.5 cursor-pointer transition-colors ${
                  timelineData?.consignment?._id === c._id
                    ? 'border-[#E50914] bg-[#6A0D25]/25'
                    : 'border-white/10 bg-[#0F0F0F] hover:border-white/30'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-white">{c.trackingId}</span>
                  <StatusBadge status={c.currentStatus} />
                </div>
                <p className="text-xs text-[#A1A1AA] mt-1 truncate">{c.hospitalId?.name}</p>
                <div className="flex items-center justify-between mt-2">
                  <span className="text-[11px] text-white">{c.hospitalGeneratedKg} kg</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setQrModal(c);
                    }}
                    className="text-[11px] text-[#E50914] hover:underline cursor-pointer"
                  >
                    View QR Code
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Append-Only Timeline */}
        <Card className="lg:col-span-2 space-y-6">
          {timelineData ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-bold font-mono text-white">
                      {timelineData.consignment.trackingId}
                    </h2>
                    <StatusBadge status={timelineData.consignment.currentStatus} />
                  </div>
                  <p className="text-xs text-[#A1A1AA] mt-1">
                    {timelineData.consignment.hospitalId?.name}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {timelineData.consignment.wasteCategories?.map((cat: any) => (
                      <WasteColorBadge key={cat} color={cat} />
                    ))}
                  </div>
                </div>
                <div className="rounded-xl bg-white p-2.5 self-start">
                  <QRCodeSVG
                    value={JSON.stringify({
                      system: 'BIOTRACKRX',
                      trackingId: timelineData.consignment.trackingId
                    })}
                    size={84}
                  />
                </div>
              </div>

              {/* Weight Reconciliation Comparison */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl bg-[#0F0F0F] border border-white/10 p-4">
                  <p className="text-[11px] text-[#A1A1AA]">Hospital Generated</p>
                  <p className="text-lg font-bold text-white mt-1">
                    {timelineData.consignment.hospitalGeneratedKg} kg
                  </p>
                </div>
                <div className="rounded-xl bg-[#0F0F0F] border border-white/10 p-4">
                  <p className="text-[11px] text-[#A1A1AA]">Collector Confirmed</p>
                  <p className="text-lg font-bold text-white mt-1">
                    {timelineData.consignment.collectorConfirmedKg ?? 'Pending'} kg
                  </p>
                </div>
                <div className="rounded-xl bg-[#0F0F0F] border border-white/10 p-4">
                  <p className="text-[11px] text-[#A1A1AA]">Facility Received</p>
                  <p className="text-lg font-bold text-white mt-1">
                    {timelineData.consignment.facilityReceivedKg ?? 'Pending'} kg
                  </p>
                </div>
              </div>

              {timelineData.consignment.discrepancyDetected && (
                <div className="rounded-xl border border-[#E50914] bg-[#6A0D25]/25 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#E50914]">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Quantity Discrepancy Flagged (Requires Authorized Review)</span>
                  </div>
                  <p className="text-xs text-white">
                    {timelineData.consignment.discrepancyDetails}
                  </p>
                  {timelineData.consignment.discrepancyReviewed ? (
                    <p className="text-xs text-[#10B981]">
                      Reviewed: {timelineData.consignment.discrepancyResolutionNote}
                    </p>
                  ) : (
                    (user?.role === 'SUPER_ADMIN' || user?.role === 'TREATMENT_OPERATOR') && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          value={resolutionNote}
                          onChange={(e) => setResolutionNote(e.target.value)}
                          placeholder="Enter authorized verification/resolution note..."
                          className="flex-1 rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2 text-xs text-white"
                        />
                        <SecondaryButton
                          onClick={() => handleReviewDiscrepancy(timelineData.consignment._id)}
                        >
                          <ShieldCheck className="h-4 w-4 text-[#10B981]" />
                          <span>Record Review</span>
                        </SecondaryButton>
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Append-Only Event Feed */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-white">
                  Append-Only Audit Trail ({timelineData.events.length} events)
                </h3>
                <div className="space-y-3 border-l-2 border-[#E50914]/50 pl-4">
                  {timelineData.events.map((ev) => (
                    <div
                      key={ev._id}
                      className="rounded-xl border border-white/10 bg-[#0F0F0F] p-3.5 text-xs space-y-1"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-white flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-[#10B981]" />
                          {ev.eventType.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[#A1A1AA]">
                          {new Date(ev.timestamp).toLocaleString()}
                        </span>
                      </div>
                      {ev.notes && <p className="text-[#A1A1AA]">{ev.notes}</p>}
                      <p className="text-[11px] text-[#A1A1AA]">
                        Actor: <span className="text-white">{ev.userId?.name || 'System'}</span> (
                        {ev.userId?.role}) • Status: <strong className="text-white">{ev.newStatus}</strong>
                        {ev.quantityKg !== undefined ? ` • Qty: ${ev.quantityKg} kg` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="text-sm text-[#A1A1AA]">Select a consignment to view its QR timeline.</p>
          )}
        </Card>
      </div>

      <Modal
        open={Boolean(qrModal)}
        onClose={() => setQrModal(null)}
        title={`Consignment QR Label: ${qrModal?.trackingId || ''}`}
      >
        {qrModal && (
          <div className="flex flex-col items-center space-y-4 text-center">
            <div className="rounded-2xl bg-white p-4">
              <QRCodeSVG
                value={JSON.stringify({ system: 'BIOTRACKRX', trackingId: qrModal.trackingId })}
                size={200}
              />
            </div>
            <p className="font-mono text-lg font-bold text-white">{qrModal.trackingId}</p>
            <p className="text-xs text-[#A1A1AA]">
              Scan with an authenticated BioTrackRx terminal to inspect the chain-of-custody.
            </p>
          </div>
        )}
      </Modal>
    </PageSection>
  );
};

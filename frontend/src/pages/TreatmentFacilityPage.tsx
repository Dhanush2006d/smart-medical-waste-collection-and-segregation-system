import React, { useEffect, useState } from 'react';
import { CheckCircle2, Factory, Flame, PackageCheck, ShieldAlert } from 'lucide-react';
import { api } from '../services/api';
import {
  Card,
  LoadingState,
  PageSection,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  WasteColorBadge,
  useToast
} from '../components/UI';

export const TreatmentFacilityPage: React.FC = () => {
  const { showToast } = useToast();
  const [incoming, setIncoming] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [facilities, setFacilities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [receivedWeights, setReceivedWeights] = useState<Record<string, string>>({});
  const [discrepancyNotes, setDiscrepancyNotes] = useState<Record<string, string>>({});
  const [methods, setMethods] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    try {
      const [incRes, recRes, facRes] = await Promise.all([
        api.get('/treatments/incoming'),
        api.get('/treatments'),
        api.get('/treatment-facilities')
      ]);
      const incItems = incRes.data.data || [];
      setIncoming(incItems);
      setRecords(recRes.data.data || []);
      setFacilities(facRes.data.data || []);
      const initW: Record<string, string> = {};
      incItems.forEach((c: any) => {
        initW[c._id] = String(c.collectorConfirmedKg ?? c.hospitalGeneratedKg);
      });
      setReceivedWeights((prev) => ({ ...initW, ...prev }));
    } catch {
      showToast('Failed to load treatment facility workspace', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleConfirmReceipt = async (consignmentId: string) => {
    try {
      await api.post('/treatments/receive', {
        consignmentId,
        receivedQuantityKg: Number(receivedWeights[consignmentId] || 0),
        discrepancyNote: discrepancyNotes[consignmentId] || undefined
      });
      showToast('Consignment receipt verified at facility');
      load();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Receipt confirmation failed';
      showToast(msg, 'error');
    }
  };

  const handleLifecycle = async (
    recordId: string,
    action: 'START_TREATMENT' | 'COMPLETE_TREATMENT' | 'RECORD_DISPOSAL'
  ) => {
    try {
      await api.patch(`/treatments/${recordId}/lifecycle`, {
        action,
        treatmentMethod: methods[recordId] || 'INCINERATION',
        disposalMethod: 'Authorized Secured Landfill / Recycler',
        disposalLocation: 'Manali Eco-Park Disposal Cell',
        batchReference: `BATCH-${Date.now().toString().slice(-6)}`
      });
      showToast(`Treatment updated: ${action.replace(/_/g, ' ')}`);
      load();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Treatment update failed';
      showToast(msg, 'error');
    }
  };

  if (loading) return <LoadingState />;

  const pendingReceipt = incoming.filter((c) => c.currentStatus === 'IN_TRANSIT');

  return (
    <PageSection>
      <div className="mb-8 text-center md:text-left">
        <h1 className="text-2xl md:text-3xl font-bold text-white flex items-center justify-center md:justify-start gap-2">
          <Factory className="h-6 w-6 text-[#E50914]" />
          <span>Treatment Facility (CBWTF) Operations</span>
        </h1>
        <p className="text-sm text-[#A1A1AA] mt-1">
          Verify incoming weights, flag discrepancies, execute treatment batches, and log final disposal. Digital records aid traceability and do not substitute for statutory compliance certificates.
        </p>
      </div>

      {/* Registered Facilities */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
        {facilities.map((f) => (
          <Card key={f._id} className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">{f.name}</h3>
              <StatusBadge status={f.isActive ? 'VERIFIED' : 'SUSPENDED'} />
            </div>
            <p className="text-xs text-[#E50914] font-mono">{f.authorizationCode}</p>
            <p className="text-xs text-[#A1A1AA]">{f.address}, {f.city}</p>
            <p className="text-xs text-white">
              Daily Capacity: {f.dailyCapacityKg} kg • Methods: {f.supportedMethods?.join(', ')}
            </p>
          </Card>
        ))}
      </div>

      {/* Incoming Consignments Awaiting Receipt */}
      <Card className="mb-10 space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <PackageCheck className="h-5 w-5 text-[#E50914]" />
          <span>Incoming Consignments In Transit ({pendingReceipt.length})</span>
        </h2>
        {pendingReceipt.length === 0 ? (
          <p className="text-xs text-[#A1A1AA]">No IN_TRANSIT consignments awaiting receipt right now.</p>
        ) : (
          <div className="space-y-4">
            {pendingReceipt.map((c) => (
              <div
                key={c._id}
                className="rounded-xl border border-white/10 bg-[#0F0F0F] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-sm font-bold text-white">{c.trackingId}</span>
                    <p className="text-xs text-[#A1A1AA]">{c.hospitalId?.name}</p>
                  </div>
                  <div className="flex gap-2">
                    {c.wasteCategories?.map((cat: any) => (
                      <WasteColorBadge key={cat} color={cat} />
                    ))}
                  </div>
                </div>
                <p className="text-xs text-white">
                  Collector Confirmed: <strong>{c.collectorConfirmedKg ?? c.hospitalGeneratedKg} kg</strong>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="number"
                    step="0.1"
                    value={receivedWeights[c._id] || ''}
                    onChange={(e) =>
                      setReceivedWeights({ ...receivedWeights, [c._id]: e.target.value })
                    }
                    placeholder="Actual Received Scale Weight (kg)"
                    className="rounded-xl border border-white/15 bg-[#1A0B14] px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={discrepancyNotes[c._id] || ''}
                    onChange={(e) =>
                      setDiscrepancyNotes({ ...discrepancyNotes, [c._id]: e.target.value })
                    }
                    placeholder="Optional discrepancy note if weight/seal differs"
                    className="rounded-xl border border-white/15 bg-[#1A0B14] px-3 py-2 text-xs text-white"
                  />
                </div>
                <PrimaryButton onClick={() => handleConfirmReceipt(c._id)}>
                  Confirm Facility Receipt
                </PrimaryButton>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Treatment Records */}
      <Card className="space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Flame className="h-5 w-5 text-[#E50914]" />
          <span>Facility Treatment &amp; Disposal Queue ({records.length})</span>
        </h2>

        <div className="space-y-4">
          {records.map((rec) => (
            <div
              key={rec._id}
              className="rounded-xl border border-white/10 bg-[#0F0F0F] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-mono text-sm font-bold text-white">{rec.trackingId}</span>
                  <p className="text-xs text-[#A1A1AA]">
                    Received: {rec.receivedQuantityKg} kg •{' '}
                    {rec.treatmentMethod ? `Method: ${rec.treatmentMethod}` : 'Method Pending'}
                  </p>
                </div>
                <StatusBadge status={rec.status} />
              </div>

              {rec.discrepancyReported && (
                <div className="flex items-center gap-2 text-xs text-[#E50914]">
                  <ShieldAlert className="h-4 w-4" />
                  <span>{rec.discrepancyNote}</span>
                </div>
              )}

              {rec.status === 'RECEIVED' && (
                <div className="flex flex-col sm:flex-row gap-3">
                  <select
                    value={methods[rec._id] || 'INCINERATION'}
                    onChange={(e) => setMethods({ ...methods, [rec._id]: e.target.value })}
                    className="rounded-xl border border-white/15 bg-[#1A0B14] px-3 py-2 text-xs text-white"
                  >
                    <option value="INCINERATION">INCINERATION</option>
                    <option value="AUTOCLAVING">AUTOCLAVING</option>
                    <option value="MICROWAVING">MICROWAVING</option>
                    <option value="CHEMICAL_DISINFECTION">CHEMICAL DISINFECTION</option>
                    <option value="SHREDDING_AND_RECYCLING">SHREDDING &amp; RECYCLING</option>
                  </select>
                  <PrimaryButton onClick={() => handleLifecycle(rec._id, 'START_TREATMENT')}>
                    Start Treatment Batch
                  </PrimaryButton>
                </div>
              )}

              {rec.status === 'IN_PROGRESS' && (
                <PrimaryButton onClick={() => handleLifecycle(rec._id, 'COMPLETE_TREATMENT')}>
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Mark Treatment Completed</span>
                </PrimaryButton>
              )}

              {rec.status === 'COMPLETED' && (
                <SecondaryButton onClick={() => handleLifecycle(rec._id, 'RECORD_DISPOSAL')}>
                  Record Final Disposal
                </SecondaryButton>
              )}

              {rec.status === 'DISPOSED' && (
                <p className="text-xs text-[#10B981]">
                  Disposed at {rec.disposalLocation} ({rec.disposalMethod}) on{' '}
                  {new Date(rec.disposalRecordedAt).toLocaleString()}
                </p>
              )}
            </div>
          ))}
        </div>
      </Card>
    </PageSection>
  );
};

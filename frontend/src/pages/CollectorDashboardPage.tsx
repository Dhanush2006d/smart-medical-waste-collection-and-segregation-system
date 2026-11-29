import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, MapPin, Navigation, Truck } from 'lucide-react';
import { api } from '../services/api';
import { useSocket } from '../contexts/SocketContext';
import { CollectionRequest, OptimizedRoute } from '../types';
import {
  Card,
  EmptyState,
  LoadingState,
  PageSection,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  WasteColorBadge,
  useToast
} from '../components/UI';

export const CollectorDashboardPage: React.FC = () => {
  const { showToast } = useToast();
  const { lastEventTs } = useSocket();
  const [tasks, setTasks] = useState<CollectionRequest[]>([]);
  const [routes, setRoutes] = useState<OptimizedRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [filesMap, setFilesMap] = useState<Record<string, File | null>>({});

  const load = async () => {
    try {
      const [reqRes, routeRes] = await Promise.all([
        api.get('/collection-requests', { params: { limit: 25 } }),
        api.get('/routes')
      ]);
      const items: CollectionRequest[] = reqRes.data.data.items || [];
      setTasks(items);
      const initWeights: Record<string, string> = {};
      items.forEach((t) => {
        initWeights[t._id] = String(t.actualCollectedKg ?? t.estimatedQuantityKg);
      });
      setWeights((prev) => ({ ...initWeights, ...prev }));
      setRoutes(routeRes.data.data || []);
    } catch {
      showToast('Failed to load collector assignments', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [lastEventTs]);

  const handleEnRoute = async (id: string) => {
    try {
      await api.patch(`/collection-requests/${id}/en-route`);
      showToast('Marked Collector En Route');
      load();
    } catch {
      showToast('Failed to update status', 'error');
    }
  };

  const handleConfirmCollection = async (id: string) => {
    const qty = Number(weights[id]);
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('Enter a positive collected weight in kg', 'error');
      return;
    }
    try {
      const fd = new FormData();
      fd.append('actualCollectedKg', String(qty));
      if (notesMap[id]) fd.append('notes', notesMap[id]);
      if (filesMap[id]) fd.append('evidence', filesMap[id]!);
      await api.patch(`/collection-requests/${id}/collect`, fd);
      showToast('Waste collection confirmed and logged to tracking timeline');
      load();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Collection confirmation failed';
      showToast(msg, 'error');
    }
  };

  const handleStartTransit = async (id: string) => {
    try {
      await api.patch(`/collection-requests/${id}/transit`);
      showToast('Consignment marked IN TRANSIT to treatment facility');
      load();
    } catch {
      showToast('Status update failed', 'error');
    }
  };

  const handleSimulateRoute = async (routeId: string) => {
    try {
      const res = await api.post(`/routes/${routeId}/simulate-step`);
      showToast(`[SIMULATED] Vehicle moved to ${res.data.data.simulation.locationLabel}`);
      load();
    } catch {
      showToast('Simulation step failed', 'error');
    }
  };

  if (loading) return <LoadingState label="Loading collector field assignments..." />;

  return (
    <PageSection>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 text-center md:text-left">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-white flex items-center justify-center md:justify-start gap-2">
            <Truck className="h-6 w-6 text-[#E50914]" />
            <span>Collector Mobile Field Dashboard</span>
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Confirm arrivals, weigh collected biomedical waste, upload evidence, and hand over to CBWTF.
          </p>
        </div>
        <Link
          to="/routes"
          className="w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#1A0B14] hover:border-[#E50914] px-4 py-2.5 text-sm font-semibold text-white"
        >
          <MapPin className="h-4 w-4 text-[#E50914]" />
          <span>Open Route Map</span>
        </Link>
      </div>

      {/* Active Simulated Route Card */}
      {routes.length > 0 && (
        <Card className="mb-8 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#E50914]">
                ACTIVE ROUTE (SOFTWARE-SIMULATED VEHICLE TELEMETRY)
              </p>
              <h2 className="text-lg font-bold text-white mt-0.5">
                {routes[0].routeCode} • Vehicle {routes[0].vehicleId?.registrationNumber}
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                {routes[0].stops.length} stops • Optimized {routes[0].optimizedDistanceKm} km •
                Simulated Stop Index: {routes[0].simulatedCurrentStopIndex}
              </p>
            </div>
            <SecondaryButton onClick={() => handleSimulateRoute(routes[0]._id)}>
              <Navigation className="h-4 w-4 text-[#E50914]" />
              <span>Simulate Move Next Stop</span>
            </SecondaryButton>
          </div>
        </Card>
      )}

      {tasks.length === 0 ? (
        <EmptyState
          title="No Assigned Collections"
          subtitle="You currently have no assigned biomedical waste collection tasks."
        />
      ) : (
        <div className="space-y-6">
          {tasks.map((t) => (
            <Card key={t._id} className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-white">{t.requestCode}</span>
                    {t.consignmentId?.trackingId && (
                      <Link
                        to={`/tracking?id=${t.consignmentId.trackingId}`}
                        className="rounded-lg bg-[#0F0F0F] border border-white/15 px-2 py-0.5 font-mono text-xs text-[#E50914]"
                      >
                        QR: {t.consignmentId.trackingId}
                      </Link>
                    )}
                    <StatusBadge status={t.status} />
                  </div>
                  <h3 className="text-base font-bold text-white mt-2">{t.hospitalId?.name}</h3>
                  <p className="text-xs text-[#A1A1AA]">{t.collectionLocation}</p>
                </div>
                <div className="text-left sm:text-right">
                  <p className="text-xs text-[#A1A1AA]">Expected Quantity</p>
                  <p className="text-lg font-bold text-white">{t.estimatedQuantityKg} kg</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {t.wasteCategories.map((c) => (
                  <WasteColorBadge key={c} color={c} />
                ))}
              </div>

              {t.status === 'ASSIGNED' && (
                <PrimaryButton onClick={() => handleEnRoute(t._id)}>
                  <Navigation className="h-4 w-4" />
                  <span>Start Pickup (En Route)</span>
                </PrimaryButton>
              )}

              {t.status === 'COLLECTOR_EN_ROUTE' && (
                <div className="rounded-xl bg-[#0F0F0F] border border-white/10 p-4 space-y-3">
                  <p className="text-xs font-bold text-white">Confirm Arrival &amp; Weigh Waste</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-[#A1A1AA] mb-1">
                        Actual Collected Weight (kg)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={weights[t._id] || ''}
                        onChange={(e) => setWeights({ ...weights, [t._id]: e.target.value })}
                        className="w-full rounded-xl border border-white/15 bg-[#1A0B14] px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-[#A1A1AA] mb-1">
                        Upload Evidence (Image/PDF)
                      </label>
                      <label className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#1A0B14] px-3 py-2 text-xs text-[#A1A1AA] cursor-pointer">
                        <Camera className="h-4 w-4 text-[#E50914]" />
                        <span className="truncate">
                          {filesMap[t._id]?.name || 'Attach manifest photo'}
                        </span>
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          className="hidden"
                          onChange={(e) =>
                            setFilesMap({ ...filesMap, [t._id]: e.target.files?.[0] || null })
                          }
                        />
                      </label>
                    </div>
                  </div>
                  <input
                    placeholder="Collection remarks (seal condition, discrepancy note)..."
                    value={notesMap[t._id] || ''}
                    onChange={(e) => setNotesMap({ ...notesMap, [t._id]: e.target.value })}
                    className="w-full rounded-xl border border-white/15 bg-[#1A0B14] px-3 py-2 text-xs text-white"
                  />
                  <PrimaryButton onClick={() => handleConfirmCollection(t._id)}>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Confirm Waste Collection</span>
                  </PrimaryButton>
                </div>
              )}

              {t.status === 'COLLECTED' && (
                <PrimaryButton onClick={() => handleStartTransit(t._id)}>
                  <Truck className="h-4 w-4" />
                  <span>Depart for Treatment Facility (In Transit)</span>
                </PrimaryButton>
              )}
            </Card>
          ))}
        </div>
      )}
    </PageSection>
  );
};

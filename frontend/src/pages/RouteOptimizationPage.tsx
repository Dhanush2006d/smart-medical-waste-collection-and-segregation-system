import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';
import { MapPin, Navigation, Play, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { CollectionRequest, OptimizedRoute, Vehicle } from '../types';
import {
  Card,
  LoadingState,
  PageSection,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  useToast
} from '../components/UI';

// Fix default Leaflet marker icon paths in Vite
const createCircleIcon = (hexColor: string, label: string) =>
  L.divIcon({
    className: 'custom-div-icon',
    html: `<div style="background:${hexColor};color:#0F0F0F;font-weight:800;font-size:11px;width:28px;height:28px;border-radius:9999px;display:flex;align-items:center;justify-content:center;border:2px solid #FFFFFF;box-shadow:0 2px 8px rgba(0,0,0,0.6)">${label}</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14]
  });

export const RouteOptimizationPage: React.FC = () => {
  const { user } = useAuth();
  const { lastEventTs } = useSocket();
  const { showToast } = useToast();
  const [routes, setRoutes] = useState<OptimizedRoute[]>([]);
  const [selectedRoute, setSelectedRoute] = useState<OptimizedRoute | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [eligibleRequests, setEligibleRequests] = useState<CollectionRequest[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [selectedReqIds, setSelectedReqIds] = useState<string[]>([]);
  const [useOsrm, setUseOsrm] = useState(true);
  const [optimizing, setOptimizing] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadAll = async () => {
    try {
      const [rRes, vRes, reqRes] = await Promise.all([
        api.get('/routes'),
        api.get('/vehicles'),
        api.get('/collection-requests', { params: { limit: 30 } })
      ]);
      const routeList: OptimizedRoute[] = rRes.data.data || [];
      setRoutes(routeList);
      if (routeList.length > 0) {
        setSelectedRoute((prev) =>
          prev ? routeList.find((r) => r._id === prev._id) || routeList[0] : routeList[0]
        );
      }
      const vList: Vehicle[] = vRes.data.data || [];
      setVehicles(vList);
      if (!selectedVehicleId && vList.length > 0) {
        const avail = vList.find((v) => v.status === 'AVAILABLE') || vList[0];
        setSelectedVehicleId(avail._id);
      }
      const reqList: CollectionRequest[] = reqRes.data.data.items || [];
      const elig = reqList.filter((r) => ['APPROVED', 'ASSIGNED'].includes(r.status));
      setEligibleRequests(elig);
      if (selectedReqIds.length === 0 && elig.length > 0) {
        setSelectedReqIds(elig.map((r) => r._id));
      }
    } catch {
      showToast('Failed to load route optimization data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [lastEventTs]);

  const handleOptimize = async () => {
    if (!selectedVehicleId || selectedReqIds.length === 0) {
      showToast('Select a vehicle and at least one APPROVED/ASSIGNED request', 'error');
      return;
    }
    setOptimizing(true);
    try {
      const res = await api.post('/routes/optimize', {
        vehicleId: selectedVehicleId,
        requestIds: selectedReqIds,
        useOsrm
      });
      showToast('Route optimized using Nearest Neighbor + 2-opt');
      setSelectedRoute(res.data.data);
      loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Route optimization failed';
      showToast(msg, 'error');
    } finally {
      setOptimizing(false);
    }
  };

  const handleSimulateStep = async () => {
    if (!selectedRoute) return;
    try {
      const res = await api.post(`/routes/${selectedRoute._id}/simulate-step`);
      showToast(`Simulated vehicle moved to: ${res.data.data.simulation.locationLabel}`);
      loadAll();
    } catch {
      showToast('Simulation step failed', 'error');
    }
  };

  if (loading) return <LoadingState label="Loading Chennai route optimization map..." />;

  const mapCenter: [number, number] = selectedRoute
    ? [selectedRoute.depot.latitude, selectedRoute.depot.longitude]
    : [13.04, 80.22];

  return (
    <PageSection>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 text-center md:text-left">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-white flex items-center justify-center md:justify-start gap-2">
            <MapPin className="h-6 w-6 text-[#E50914]" />
            <span>Route Optimization &amp; Simulated Fleet Map</span>
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Nearest Neighbor + 2-opt optimization over OSRM road network with clearly labeled Haversine fallback.
          </p>
        </div>
      </div>

      {/* Optimizer Controls (Super Admin) */}
      {user?.role === 'SUPER_ADMIN' && (
        <Card className="mb-8 space-y-5">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#E50914]" />
            <span>Generate Optimized Pickup Route</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-[#A1A1AA] mb-1">Select Collection Vehicle</label>
              <select
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2.5 text-sm text-white"
              >
                {vehicles.map((v) => (
                  <option key={v._id} value={v._id}>
                    {v.registrationNumber} — {v.maxPayloadKg - v.currentLoadKg} kg free ({v.status})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={useOsrm}
                  onChange={(e) => setUseOsrm(e.target.checked)}
                  className="accent-[#E50914]"
                />
                <span>Use OSRM OpenStreetMap Road Distance (falls back to Haversine if unreachable)</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[#A1A1AA] mb-2">
              Approved / Assigned Requests ({eligibleRequests.length} available)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto rounded-xl border border-white/15 bg-[#0F0F0F] p-3">
              {eligibleRequests.map((r) => (
                <label key={r._id} className="flex items-center justify-between text-xs cursor-pointer p-1.5 rounded hover:bg-white/5">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selectedReqIds.includes(r._id)}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedReqIds([...selectedReqIds, r._id]);
                        else setSelectedReqIds(selectedReqIds.filter((id) => id !== r._id));
                      }}
                      className="accent-[#E50914]"
                    />
                    <span className="text-white truncate max-w-[200px]">
                      {r.requestCode} — {r.hospitalId?.name?.replace('[DEMO - FICTIONAL] ', '')}
                    </span>
                  </span>
                  <span className="text-[#FACC15] font-semibold">{r.estimatedQuantityKg} kg</span>
                </label>
              ))}
            </div>
          </div>

          <PrimaryButton onClick={handleOptimize} loading={optimizing}>
            <Navigation className="h-4 w-4" />
            <span>Run Nearest Neighbor + 2-Opt Optimization</span>
          </PrimaryButton>
        </Card>
      )}

      {/* Route Comparison & Map */}
      {selectedRoute && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold text-white">{selectedRoute.routeCode}</h3>
                  <StatusBadge status={selectedRoute.status} />
                </div>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  Method:{' '}
                  <strong className="text-white">
                    {selectedRoute.distanceMethod === 'OSRM_ROAD_NETWORK'
                      ? 'OSRM Road Network'
                      : 'Haversine Straight-Line Fallback (not actual road distance)'}
                  </strong>
                </p>
              </div>
              <SecondaryButton onClick={handleSimulateStep}>
                <Play className="h-4 w-4 text-[#E50914]" />
                <span>Simulate Next Vehicle Step</span>
              </SecondaryButton>
            </div>

            <div className="h-[420px] w-full rounded-2xl overflow-hidden border border-white/10">
              <MapContainer center={mapCenter} zoom={11} style={{ height: '100%', width: '100%' }}>
                <TileLayer
                  attribution="&copy; OpenStreetMap contributors"
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {/* Depot Marker */}
                <Marker
                  position={[selectedRoute.depot.latitude, selectedRoute.depot.longitude]}
                  icon={createCircleIcon('#FACC15', 'D')}
                >
                  <Popup>Depot: {selectedRoute.depot.label}</Popup>
                </Marker>

                {/* Ordered Hospital Stops */}
                {selectedRoute.stops.map((stop) => (
                  <Marker
                    key={stop.sequence}
                    position={[stop.latitude, stop.longitude]}
                    icon={createCircleIcon(
                      stop.status === 'ARRIVED' || stop.status === 'COLLECTED' ? '#10B981' : '#E50914',
                      String(stop.sequence)
                    )}
                  >
                    <Popup>
                      Stop #{stop.sequence}: {stop.hospitalName} ({stop.expectedQuantityKg} kg)
                    </Popup>
                  </Marker>
                ))}

                {/* Treatment Facility Marker */}
                {selectedRoute.treatmentFacilityId && (
                  <Marker
                    position={[
                      selectedRoute.treatmentFacilityId.latitude,
                      selectedRoute.treatmentFacilityId.longitude
                    ]}
                    icon={createCircleIcon('#3B82F6', 'TF')}
                  >
                    <Popup>Treatment Facility: {selectedRoute.treatmentFacilityId.name}</Popup>
                  </Marker>
                )}

                {/* Simulated Vehicle Marker */}
                {selectedRoute.vehicleId?.simulatedCurrentLocation && (
                  <Marker
                    position={[
                      selectedRoute.vehicleId.simulatedCurrentLocation.latitude,
                      selectedRoute.vehicleId.simulatedCurrentLocation.longitude
                    ]}
                    icon={createCircleIcon('#FFFFFF', 'V')}
                  >
                    <Popup>
                      [SIMULATED] {selectedRoute.vehicleId.registrationNumber}
                    </Popup>
                  </Marker>
                )}

                {/* Route Line */}
                {selectedRoute.geometryCoordinates?.length > 1 && (
                  <Polyline
                    positions={selectedRoute.geometryCoordinates}
                    pathOptions={{ color: '#E50914', weight: 4, opacity: 0.85 }}
                  />
                )}
              </MapContainer>
            </div>
          </Card>

          <Card className="space-y-5">
            <div>
              <label className="block text-xs text-[#A1A1AA] mb-1">Select Saved Route</label>
              <select
                value={selectedRoute._id}
                onChange={(e) => {
                  const found = routes.find((r) => r._id === e.target.value);
                  if (found) setSelectedRoute(found);
                }}
                className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2 text-xs text-white"
              >
                {routes.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.routeCode} ({r.stops.length} stops — {r.optimizedDistanceKm} km)
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-xl bg-[#0F0F0F] border border-white/10 p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#A1A1AA]">Original Distance:</span>
                <span className="text-white font-semibold">{selectedRoute.originalDistanceKm} km</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A1A1AA]">Optimized Distance:</span>
                <span className="text-[#10B981] font-bold">{selectedRoute.optimizedDistanceKm} km</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A1A1AA]">Distance Reduction:</span>
                <span className="text-[#FACC15] font-bold">{selectedRoute.distanceReductionPct}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A1A1AA]">Est. Road Travel Time:</span>
                <span className="text-white">
                  {selectedRoute.estimatedDurationMin !== null
                    ? `${selectedRoute.estimatedDurationMin} min`
                    : 'N/A (Haversine Fallback)'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#A1A1AA]">Total Payload:</span>
                <span className="text-white">{selectedRoute.totalLoadKg} kg</span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#A1A1AA]">
                Optimized Collection Sequence
              </p>
              {selectedRoute.stops.map((s) => (
                <div
                  key={s.sequence}
                  className="rounded-xl border border-white/10 bg-[#0F0F0F] p-3 text-xs flex items-center justify-between"
                >
                  <div>
                    <p className="font-semibold text-white">
                      #{s.sequence}. {s.hospitalName.replace('[DEMO - FICTIONAL] ', '')}
                    </p>
                    <p className="text-[#A1A1AA]">
                      {s.expectedQuantityKg} kg • Priority {s.priorityScore}
                    </p>
                  </div>
                  <StatusBadge status={s.status} />
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </PageSection>
  );
};

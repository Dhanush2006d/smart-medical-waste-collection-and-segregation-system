import React, { useEffect, useState } from 'react';
import { Plus, Truck, Users } from 'lucide-react';
import { api } from '../services/api';
import { Vehicle } from '../types';
import {
  Card,
  LoadingState,
  Modal,
  PageSection,
  PrimaryButton,
  StatusBadge,
  WasteColorBadge,
  useToast
} from '../components/UI';

export const FleetPage: React.FC = () => {
  const { showToast } = useToast();
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [collectors, setCollectors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const [form, setForm] = useState({
    registrationNumber: '',
    vehicleType: 'Closed Bio-Van',
    maxPayloadKg: 500,
    depotLabel: 'Guindy Central Fleet Depot',
    latitude: 13.0102,
    longitude: 80.2155
  });

  const load = async () => {
    setLoading(true);
    try {
      const [vRes, cRes] = await Promise.all([api.get('/vehicles'), api.get('/collectors')]);
      setVehicles(vRes.data.data || []);
      setCollectors(cRes.data.data || []);
    } catch {
      showToast('Failed to load fleet data', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/vehicles', {
        registrationNumber: form.registrationNumber,
        vehicleType: form.vehicleType,
        maxPayloadKg: Number(form.maxPayloadKg),
        compatibleCategories: ['YELLOW', 'RED', 'WHITE', 'BLUE'],
        depotLocation: {
          label: form.depotLabel,
          latitude: Number(form.latitude),
          longitude: Number(form.longitude)
        }
      });
      showToast('Vehicle added to fleet');
      setOpen(false);
      load();
    } catch {
      showToast('Could not create vehicle', 'error');
    }
  };

  if (loading) return <LoadingState />;

  return (
    <PageSection>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 text-center md:text-left">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-white flex items-center justify-center md:justify-start gap-2">
            <Truck className="h-6 w-6 text-[#E50914]" />
            <span>Vehicles &amp; Collection Agents</span>
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Payload limits, waste category compatibility, and simulated location telemetry.
          </p>
        </div>
        <PrimaryButton onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4" />
          <span>Add Vehicle</span>
        </PrimaryButton>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-12">
        {vehicles.map((v) => {
          const pct = Math.min(100, Math.round((v.currentLoadKg / Math.max(1, v.maxPayloadKg)) * 100));
          return (
            <Card key={v._id} className="space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-lg font-bold text-white">{v.registrationNumber}</h3>
                  <p className="text-xs text-[#A1A1AA]">{v.vehicleType}</p>
                </div>
                <StatusBadge status={v.status} />
              </div>

              <div className="flex flex-wrap gap-2">
                {v.compatibleCategories.map((c) => (
                  <WasteColorBadge key={c} color={c} />
                ))}
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-[#A1A1AA]">Current Load</span>
                  <span className="text-white font-semibold">
                    {v.currentLoadKg} / {v.maxPayloadKg} kg ({pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#0F0F0F] overflow-hidden">
                  <div className="h-full bg-[#E50914]" style={{ width: `${pct}%` }} />
                </div>
              </div>

              <div className="text-xs text-[#A1A1AA] space-y-1">
                <p>
                  Assigned Collector:{' '}
                  <strong className="text-white">
                    {v.assignedCollectorId ? `${v.assignedCollectorId.name} (${v.assignedCollectorId.employeeCode})` : 'Unassigned'}
                  </strong>
                </p>
                <p>
                  [SIMULATED LOCATION]: {v.simulatedCurrentLocation.latitude.toFixed(4)},{' '}
                  {v.simulatedCurrentLocation.longitude.toFixed(4)}
                </p>
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <h2 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
          <Users className="h-5 w-5 text-[#E50914]" />
          <span>Registered Collection Agents ({collectors.length})</span>
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase text-[#A1A1AA]">
                <th className="py-3 pr-4">Code</th>
                <th className="py-3 pr-4">Name</th>
                <th className="py-3 pr-4">Phone</th>
                <th className="py-3 pr-4">Vehicle</th>
                <th className="py-3 pr-4">Completed</th>
                <th className="py-3">Availability</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {collectors.map((c) => (
                <tr key={c._id}>
                  <td className="py-3 pr-4 font-mono text-xs text-white">{c.employeeCode}</td>
                  <td className="py-3 pr-4 text-xs font-semibold text-white">{c.name}</td>
                  <td className="py-3 pr-4 text-xs text-[#A1A1AA]">{c.phone}</td>
                  <td className="py-3 pr-4 text-xs text-white">
                    {c.assignedVehicleId?.registrationNumber || 'None'}
                  </td>
                  <td className="py-3 pr-4 text-xs text-white">{c.completedCollectionsCount}</td>
                  <td className="py-3">
                    <StatusBadge status={c.availabilityStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Register Collection Vehicle">
        <form onSubmit={handleCreate} className="space-y-4">
          <input
            required
            placeholder="Registration Number (e.g. TN-01-DEMO-105)"
            value={form.registrationNumber}
            onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
            className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2 text-sm text-white"
          />
          <input
            required
            placeholder="Vehicle Type"
            value={form.vehicleType}
            onChange={(e) => setForm({ ...form, vehicleType: e.target.value })}
            className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2 text-sm text-white"
          />
          <input
            required
            type="number"
            placeholder="Max Payload (kg)"
            value={form.maxPayloadKg}
            onChange={(e) => setForm({ ...form, maxPayloadKg: Number(e.target.value) })}
            className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2 text-sm text-white"
          />
          <PrimaryButton type="submit">Save Vehicle</PrimaryButton>
        </form>
      </Modal>
    </PageSection>
  );
};

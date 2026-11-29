import React, { useEffect, useState } from 'react';
import { Building2, Plus, Search } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { Hospital } from '../types';
import {
  Card,
  LoadingState,
  Modal,
  PageSection,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  useToast
} from '../components/UI';

export const HospitalsPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    name: '',
    registrationId: '',
    address: '',
    city: 'Chennai',
    state: 'Tamil Nadu',
    pinCode: '600001',
    latitude: 13.06,
    longitude: 80.24,
    contactPerson: '',
    contactPhone: '',
    contactEmail: '',
    hospitalType: 'MULTI_SPECIALTY',
    storageCapacityKg: 200
  });

  const loadHospitals = async () => {
    setLoading(true);
    try {
      const res = await api.get('/hospitals', {
        params: { page, limit: 8, search: search || undefined, hospitalType: typeFilter || undefined }
      });
      setHospitals(res.data.data.items || []);
      setTotal(res.data.data.total || 0);
    } catch {
      showToast('Failed to load hospitals', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHospitals();
  }, [page, search, typeFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/hospitals', {
        ...form,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        storageCapacityKg: Number(form.storageCapacityKg),
        verificationStatus: 'VERIFIED'
      });
      showToast('Hospital registered successfully');
      setModalOpen(false);
      loadHospitals();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Registration failed';
      showToast(msg, 'error');
    }
  };

  const toggleVerification = async (h: Hospital) => {
    const next = h.verificationStatus === 'VERIFIED' ? 'SUSPENDED' : 'VERIFIED';
    try {
      await api.put(`/hospitals/${h._id}`, { verificationStatus: next });
      showToast(`Hospital status updated to ${next}`);
      loadHospitals();
    } catch {
      showToast('Update failed', 'error');
    }
  };

  return (
    <PageSection>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 text-center md:text-left">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-white flex items-center justify-center md:justify-start gap-2">
            <Building2 className="h-6 w-6 text-[#E50914]" />
            <span>Healthcare Facilities Directory</span>
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Isolated organization workspaces. Fictional Chennai demonstration dataset clearly marked.
          </p>
        </div>
        {user?.role === 'SUPER_ADMIN' && (
          <PrimaryButton onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            <span>Register Hospital</span>
          </PrimaryButton>
        )}
      </div>

      {/* Search & Filters */}
      <Card className="mb-8">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#A1A1AA] absolute left-3.5 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              placeholder="Search hospital name, registration ID, or address..."
              className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] pl-10 pr-4 py-2.5 text-sm text-white focus:border-[#E50914] focus:outline-none"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => {
              setPage(1);
              setTypeFilter(e.target.value);
            }}
            className="rounded-xl border border-white/15 bg-[#0F0F0F] px-4 py-2.5 text-sm text-white"
          >
            <option value="">All Hospital Types</option>
            <option value="MULTI_SPECIALTY">Multi-Specialty</option>
            <option value="TEACHING">Teaching</option>
            <option value="GENERAL">General</option>
            <option value="DIAGNOSTIC">Diagnostic</option>
            <option value="CLINIC">Clinic</option>
          </select>
        </div>
      </Card>

      {loading ? (
        <LoadingState />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {hospitals.map((h) => {
            const pct = Math.min(100, Math.round((h.currentStoredKg / Math.max(1, h.storageCapacityKg)) * 100));
            return (
              <Card key={h._id} className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-white">{h.name}</h3>
                    <p className="text-xs text-[#A1A1AA] mt-0.5">
                      {h.registrationId} • {h.hospitalType.replace(/_/g, ' ')}
                    </p>
                  </div>
                  <StatusBadge status={h.verificationStatus} />
                </div>

                <div className="text-xs text-[#A1A1AA] space-y-1">
                  <p>{h.address}, {h.city} - {h.pinCode}</p>
                  <p>Coordinates: {h.latitude.toFixed(4)}, {h.longitude.toFixed(4)}</p>
                  <p>Contact: {h.contactPerson} ({h.contactPhone})</p>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[#A1A1AA]">Storage Utilization</span>
                    <span className="text-white font-semibold">
                      {h.currentStoredKg} / {h.storageCapacityKg} kg ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#0F0F0F] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#E50914]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {user?.role === 'SUPER_ADMIN' && (
                  <div className="pt-2 flex justify-end">
                    <SecondaryButton onClick={() => toggleVerification(h)}>
                      {h.verificationStatus === 'VERIFIED' ? 'Suspend Facility' : 'Verify Facility'}
                    </SecondaryButton>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {total > 8 && (
        <div className="flex items-center justify-center gap-4 mt-8">
          <SecondaryButton disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </SecondaryButton>
          <span className="text-xs text-[#A1A1AA]">
            Page {page} of {Math.ceil(total / 8)}
          </span>
          <SecondaryButton disabled={page * 8 >= total} onClick={() => setPage((p) => p + 1)}>
            Next
          </SecondaryButton>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Register New Hospital">
        <form onSubmit={handleCreate} className="space-y-4">
          <input
            required
            placeholder="Hospital Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-4 py-2.5 text-sm text-white"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              required
              placeholder="Registration ID (e.g. TN-CHN-015)"
              value={form.registrationId}
              onChange={(e) => setForm({ ...form, registrationId: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-4 py-2.5 text-sm text-white"
            />
            <select
              value={form.hospitalType}
              onChange={(e) => setForm({ ...form, hospitalType: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-4 py-2.5 text-sm text-white"
            >
              <option value="MULTI_SPECIALTY">Multi-Specialty</option>
              <option value="GENERAL">General</option>
              <option value="TEACHING">Teaching</option>
              <option value="DIAGNOSTIC">Diagnostic</option>
              <option value="CLINIC">Clinic</option>
            </select>
          </div>
          <input
            required
            placeholder="Street Address"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-4 py-2.5 text-sm text-white"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              required
              type="number"
              step="0.0001"
              placeholder="Latitude"
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })}
              className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-4 py-2.5 text-sm text-white"
            />
            <input
              required
              type="number"
              step="0.0001"
              placeholder="Longitude"
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: Number(e.target.value) })}
              className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-4 py-2.5 text-sm text-white"
            />
            <input
              required
              type="number"
              placeholder="Capacity (kg)"
              value={form.storageCapacityKg}
              onChange={(e) => setForm({ ...form, storageCapacityKg: Number(e.target.value) })}
              className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-4 py-2.5 text-sm text-white"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              required
              placeholder="Contact Person"
              value={form.contactPerson}
              onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-4 py-2.5 text-sm text-white"
            />
            <input
              required
              placeholder="Phone"
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-4 py-2.5 text-sm text-white"
            />
            <input
              required
              type="email"
              placeholder="Email"
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-4 py-2.5 text-sm text-white"
            />
          </div>
          <PrimaryButton type="submit">Save Hospital</PrimaryButton>
        </form>
      </Modal>
    </PageSection>
  );
};

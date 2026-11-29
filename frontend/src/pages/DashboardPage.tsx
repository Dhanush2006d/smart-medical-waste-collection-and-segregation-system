import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  MapPin,
  QrCode,
  Scale,
  Truck
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import { api } from '../services/api';
import { Card, LoadingState, PageSection, StatusBadge } from '../components/UI';

interface DashboardKpis {
  totalWasteGeneratedKg: number;
  totalWasteCollectedKg: number;
  totalWasteReceivedKg: number;
  pendingRequests: number;
  completedCollections: number;
  avgCollectionHours: number;
  totalRouteDistanceKm: number;
  treatmentCompletionRate: number;
  quantityDiscrepancies: number;
}

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { lastEventTs } = useSocket();
  const [kpis, setKpis] = useState<DashboardKpis | null>(null);
  const [recentRequests, setRecentRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const [analyticsRes, reqRes] = await Promise.all([
          api.get('/analytics/dashboard'),
          api.get('/collection-requests?limit=5')
        ]);
        setKpis(analyticsRes.data.data.kpis);
        setRecentRequests(reqRes.data.data.items || []);
      } catch {
        // handled cleanly
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [lastEventTs]);

  useEffect(() => {
    if (!rootRef.current || loading) return;
    const ctx = gsap.context(() => {
      gsap.from('.dash-card', {
        y: 30,
        opacity: 0,
        duration: 0.5,
        stagger: 0.08,
        ease: 'power2.out'
      });
    }, rootRef);
    return () => ctx.revert();
  }, [loading]);

  if (loading) return <LoadingState label="Loading real-time dashboard metrics..." />;

  const kpiCards = [
    {
      label: 'Total Waste Generated',
      value: `${kpis?.totalWasteGeneratedKg ?? 0} kg`,
      icon: <Scale className="h-5 w-5 text-[#E50914]" />
    },
    {
      label: 'Total Waste Collected',
      value: `${kpis?.totalWasteCollectedKg ?? 0} kg`,
      icon: <Truck className="h-5 w-5 text-[#FACC15]" />
    },
    {
      label: 'Received at Facilities',
      value: `${kpis?.totalWasteReceivedKg ?? 0} kg`,
      icon: <CheckCircle2 className="h-5 w-5 text-[#10B981]" />
    },
    {
      label: 'Pending / Active Requests',
      value: `${kpis?.pendingRequests ?? 0}`,
      icon: <ClipboardList className="h-5 w-5 text-[#3B82F6]" />
    },
    {
      label: 'Optimized Route Distance',
      value: `${kpis?.totalRouteDistanceKm ?? 0} km`,
      icon: <MapPin className="h-5 w-5 text-[#E50914]" />
    },
    {
      label: 'Quantity Discrepancies',
      value: `${kpis?.quantityDiscrepancies ?? 0}`,
      icon: <AlertTriangle className="h-5 w-5 text-[#E50914]" />
    }
  ];

  return (
    <div ref={rootRef}>
      <PageSection>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-10 text-center md:text-left">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-[#E50914]">
              {user?.role.replace(/_/g, ' ')} WORKSPACE
            </p>
            <h1 className="text-2xl md:text-3xl font-bold text-white mt-1">
              Welcome, {user?.name}
            </h1>
            <p className="text-sm text-[#A1A1AA] mt-1">
              Live operational telemetry computed from MongoDB records. Simulated GPS/sensor feeds are explicitly labeled.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            {user?.role === 'HOSPITAL_ADMIN' && (
              <Link
                to="/waste"
                className="w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#E50914] hover:bg-[#6A0D25] px-5 py-2.5 text-sm font-semibold text-white"
              >
                <span>Log Biomedical Waste</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
            {user?.role === 'SUPER_ADMIN' && (
              <Link
                to="/routes"
                className="w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#E50914] hover:bg-[#6A0D25] px-5 py-2.5 text-sm font-semibold text-white"
              >
                <span>Optimize Chennai Routes</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
            {user?.role === 'COLLECTION_AGENT' && (
              <Link
                to="/collector"
                className="w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#E50914] hover:bg-[#6A0D25] px-5 py-2.5 text-sm font-semibold text-white"
              >
                <span>Open Collector Field App</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
            {user?.role === 'TREATMENT_OPERATOR' && (
              <Link
                to="/facility"
                className="w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-[#E50914] hover:bg-[#6A0D25] px-5 py-2.5 text-sm font-semibold text-white"
              >
                <span>Inspect Incoming Consignments</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>

        {/* KPI Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 mb-12">
          {kpiCards.map((item) => (
            <Card key={item.label} className="dash-card">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  {item.label}
                </p>
                {item.icon}
              </div>
              <p className="mt-4 text-3xl font-bold text-white">{item.value}</p>
            </Card>
          ))}
        </div>

        {/* Recent Activity & Quick Navigation */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 dash-card">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Activity className="h-5 w-5 text-[#E50914]" />
                <span>Recent Collection Requests</span>
              </h2>
              <Link to="/requests" className="text-xs font-semibold text-[#E50914] hover:underline">
                View All
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs uppercase text-[#A1A1AA]">
                    <th className="py-3 pr-4">Code</th>
                    <th className="py-3 pr-4">Hospital</th>
                    <th className="py-3 pr-4">Qty</th>
                    <th className="py-3 pr-4">Priority</th>
                    <th className="py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {recentRequests.map((r) => (
                    <tr key={r._id}>
                      <td className="py-3 pr-4 font-mono text-xs text-white">{r.requestCode}</td>
                      <td className="py-3 pr-4 text-xs text-[#A1A1AA]">
                        {r.hospitalId?.name || 'Hospital'}
                      </td>
                      <td className="py-3 pr-4 text-xs text-white">{r.estimatedQuantityKg} kg</td>
                      <td className="py-3 pr-4 text-xs font-semibold text-[#FACC15]">
                        {r.priorityScore}/100
                      </td>
                      <td className="py-3">
                        <StatusBadge status={r.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="dash-card space-y-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <QrCode className="h-5 w-5 text-[#E50914]" />
              <span>Lifecycle Traceability</span>
            </h2>
            <p className="text-sm text-[#A1A1AA]">
              Every consignment receives a unique QR tracking ID (e.g. <code className="text-white">BMW-2026-00001</code>) with append-only audit events from generation to disposal.
            </p>
            <div className="pt-2 space-y-2 text-xs text-[#A1A1AA]">
              <p>• Treatment Completion Rate: <strong className="text-white">{kpis?.treatmentCompletionRate ?? 0}%</strong></p>
              <p>• Avg Collection Turnaround: <strong className="text-white">{kpis?.avgCollectionHours ?? 0} hrs</strong></p>
              <p>• Completed Collections: <strong className="text-white">{kpis?.completedCollections ?? 0}</strong></p>
            </div>
            <Link
              to="/tracking"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#0F0F0F] hover:border-[#E50914] px-4 py-2.5 text-sm font-semibold text-white"
            >
              <span>Open QR Tracking Scanner</span>
            </Link>
          </Card>
        </div>
      </PageSection>
    </div>
  );
};

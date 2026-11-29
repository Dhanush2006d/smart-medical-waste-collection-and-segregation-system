import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Activity, Download, Printer } from 'lucide-react';
import { api } from '../services/api';
import {
  Card,
  LoadingState,
  PageSection,
  SecondaryButton,
  useToast
} from '../components/UI';

const CATEGORY_HEX: Record<string, string> = {
  YELLOW: '#FACC15',
  RED: '#E50914',
  WHITE: '#F4F4F5',
  BLUE: '#3B82F6'
};

export const AnalyticsPage: React.FC = () => {
  const { showToast } = useToast();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [trendMode, setTrendMode] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [wasteColor, setWasteColor] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/analytics/dashboard', {
        params: { wasteColor: wasteColor || undefined }
      });
      setData(res.data.data);
    } catch {
      showToast('Failed to load analytics', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [wasteColor]);

  const exportCsv = async () => {
    try {
      const res = await api.get('/analytics/export/csv', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'biotrackrx-analytics.csv';
      a.click();
    } catch {
      showToast('CSV export failed', 'error');
    }
  };

  if (loading || !data) return <LoadingState />;

  const { kpis, charts } = data;
  const activeTrend =
    trendMode === 'daily'
      ? charts.dailyTrend
      : trendMode === 'weekly'
      ? charts.weeklyTrend
      : charts.monthlyTrend;
  const xKey = trendMode === 'daily' ? 'date' : trendMode === 'weekly' ? 'week' : 'month';

  return (
    <PageSection>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 text-center md:text-left">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-white flex items-center justify-center md:justify-start gap-2">
            <Activity className="h-6 w-6 text-[#E50914]" />
            <span>Analytics &amp; Compliance Reporting</span>
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            All metrics computed live from persisted MongoDB waste, route, and treatment records.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3 no-print">
          <select
            value={wasteColor}
            onChange={(e) => setWasteColor(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#1A0B14] px-3 py-2 text-xs text-white"
          >
            <option value="">All Waste Categories</option>
            <option value="YELLOW">YELLOW</option>
            <option value="RED">RED</option>
            <option value="WHITE">WHITE</option>
            <option value="BLUE">BLUE</option>
          </select>
          <SecondaryButton onClick={exportCsv}>
            <Download className="h-4 w-4" />
            <span>CSV Export</span>
          </SecondaryButton>
          <SecondaryButton onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            <span>Print PDF</span>
          </SecondaryButton>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <Card>
          <p className="text-xs text-[#A1A1AA]">Generated</p>
          <p className="text-2xl font-bold text-white mt-1">{kpis.totalWasteGeneratedKg} kg</p>
        </Card>
        <Card>
          <p className="text-xs text-[#A1A1AA]">Collected</p>
          <p className="text-2xl font-bold text-white mt-1">{kpis.totalWasteCollectedKg} kg</p>
        </Card>
        <Card>
          <p className="text-xs text-[#A1A1AA]">Treatment Completion</p>
          <p className="text-2xl font-bold text-[#10B981] mt-1">{kpis.treatmentCompletionRate}%</p>
        </Card>
        <Card>
          <p className="text-xs text-[#A1A1AA]">Avg Turnaround</p>
          <p className="text-2xl font-bold text-[#FACC15] mt-1">{kpis.avgCollectionHours} hrs</p>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <Card>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-white">Waste Generation Trend (kg)</h2>
            <div className="flex gap-1.5 no-print">
              {(['daily', 'weekly', 'monthly'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setTrendMode(m)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    trendMode === m ? 'bg-[#E50914] text-white' : 'bg-[#0F0F0F] text-[#A1A1AA]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={activeTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey={xKey} stroke="#A1A1AA" fontSize={11} />
                <YAxis stroke="#A1A1AA" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0F0F0F', border: '1px solid #E50914' }} />
                <Line type="monotone" dataKey="totalKg" stroke="#E50914" strokeWidth={2.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h2 className="text-base font-bold text-white mb-4">Waste by BMW Category (kg)</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.wasteByCategory}
                  dataKey="totalKg"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  label
                >
                  {charts.wasteByCategory.map((entry: any) => (
                    <Cell key={entry.category} fill={CATEGORY_HEX[entry.category] || '#E50914'} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ backgroundColor: '#0F0F0F', border: '1px solid #E50914' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h2 className="text-base font-bold text-white mb-4">Hospital-Wise Waste Comparison (kg)</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.hospitalComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="hospitalName" stroke="#A1A1AA" fontSize={10} hide />
                <YAxis stroke="#A1A1AA" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0F0F0F', border: '1px solid #E50914' }} />
                <Bar dataKey="totalKg" fill="#E50914" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h2 className="text-base font-bold text-white mb-4">Fleet Payload Utilization (%)</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.vehicleUtilization}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="vehicle" stroke="#A1A1AA" fontSize={11} />
                <YAxis stroke="#A1A1AA" fontSize={11} />
                <Tooltip contentStyle={{ backgroundColor: '#0F0F0F', border: '1px solid #E50914' }} />
                <Bar dataKey="utilizationPct" fill="#FACC15" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </PageSection>
  );
};

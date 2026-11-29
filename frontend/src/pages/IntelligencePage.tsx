import React, { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { AlertTriangle, BrainCircuit, Check, RefreshCw, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import {
  Card,
  LoadingState,
  PageSection,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  useToast
} from '../components/UI';

export const IntelligencePage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [prediction, setPrediction] = useState<any>(null);
  const [anomalies, setAnomalies] = useState<any[]>([]);
  const [recommendations, setRecommendations] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [predRes, anomRes] = await Promise.all([
        api.get('/predictions'),
        api.get('/anomalies')
      ]);
      setPrediction(predRes.data.data);
      setAnomalies(anomRes.data.data || []);

      if (user?.role === 'SUPER_ADMIN') {
        const recRes = await api.get('/recommendations/collection');
        setRecommendations(recRes.data.data);
      }
    } catch {
      showToast('Failed to load intelligence module', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const runScan = async () => {
    try {
      const res = await api.post('/anomalies/scan');
      showToast(`Anomaly scan complete (${res.data.data.newlyDetectedCount} new alerts)`);
      setAnomalies(res.data.data.alerts || []);
    } catch {
      showToast('Scan failed', 'error');
    }
  };

  const resolveAnomaly = async (id: string) => {
    try {
      await api.patch(`/anomalies/${id}/review`, {
        status: 'RESOLVED',
        reviewNote: 'Reviewed by authorized administrator'
      });
      showToast('Anomaly marked resolved');
      load();
    } catch {
      showToast('Update failed', 'error');
    }
  };

  if (loading) return <LoadingState label="Computing statistical forecasts & anomaly analysis..." />;

  const combinedSeries = [
    ...(prediction?.historicalPoints || []).map((p: any) => ({
      date: p.date,
      actualKg: p.actualKg,
      predictedKg: null
    })),
    ...(prediction?.predictedPoints || []).map((p: any) => ({
      date: p.date,
      actualKg: null,
      predictedKg: p.predictedKg
    }))
  ];

  return (
    <PageSection>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 text-center md:text-left">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-white flex items-center justify-center md:justify-start gap-2">
            <BrainCircuit className="h-6 w-6 text-[#E50914]" />
            <span>Forecasting, Anomaly Review &amp; Recommendations</span>
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Predictions are statistical estimates (7-day moving average + linear regression) and clearly separated from actual recorded quantities.
          </p>
        </div>
        {user?.role === 'SUPER_ADMIN' && (
          <PrimaryButton onClick={runScan}>
            <RefreshCw className="h-4 w-4" />
            <span>Run Anomaly Detection Scan</span>
          </PrimaryButton>
        )}
      </div>

      {/* 7-Day Forecast Chart */}
      <Card className="mb-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-white">
              7-Day Waste Generation Forecast ({prediction?.hospitalName})
            </h2>
            <p className="text-xs text-[#A1A1AA]">{prediction?.disclaimer}</p>
          </div>
          <span className="rounded-full bg-[#FACC15]/15 border border-[#FACC15]/40 px-3 py-1 text-xs font-semibold text-[#FACC15]">
            Moving Avg: {prediction?.movingAverageKg} kg/day • Slope: {prediction?.slopePerDay}
          </span>
        </div>

        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={combinedSeries}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
              <XAxis dataKey="date" stroke="#A1A1AA" fontSize={11} />
              <YAxis stroke="#A1A1AA" fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: '#0F0F0F', border: '1px solid #E50914' }} />
              <Line
                type="monotone"
                dataKey="actualKg"
                name="Actual Recorded (kg)"
                stroke="#10B981"
                strokeWidth={2.5}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="predictedKg"
                name="Predicted Estimate (kg)"
                stroke="#FACC15"
                strokeDasharray="5 5"
                strokeWidth={2.5}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Anomaly Alerts */}
      <Card className="mb-8 space-y-4">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-[#E50914]" />
          <span>Operational Anomaly Alerts ({anomalies.length})</span>
        </h2>
        <p className="text-xs text-[#A1A1AA]">
          Statistical variances and SLA delays surfaced for human operational review (never automatic accusations).
        </p>
        <div className="space-y-3">
          {anomalies.map((a) => (
            <div
              key={a._id}
              className="rounded-xl border border-white/10 bg-[#0F0F0F] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={a.severity} />
                  <span className="text-xs font-bold text-white">
                    {a.alertType.replace(/_/g, ' ')}
                  </span>
                  <StatusBadge status={a.status} />
                </div>
                <p className="text-xs text-[#A1A1AA]">{a.summary}</p>
              </div>
              {user?.role === 'SUPER_ADMIN' && a.status !== 'RESOLVED' && (
                <SecondaryButton onClick={() => resolveAnomaly(a._id)}>
                  <Check className="h-4 w-4 text-[#10B981]" />
                  <span>Mark Reviewed</span>
                </SecondaryButton>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Intelligent Recommendations (Super Admin) */}
      {recommendations && (
        <Card className="space-y-4">
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#FACC15]" />
            <span>Intelligent Dispatch Recommendations</span>
          </h2>
          <div className="space-y-3">
            {recommendations.recommendedServeOrder?.map((item: any) => (
              <div
                key={item.requestId}
                className="rounded-xl border border-white/10 bg-[#0F0F0F] p-4 space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white">
                    Rank #{item.rank}: {item.requestCode} — {item.hospitalName}
                  </span>
                  <span className="text-xs font-semibold text-[#FACC15]">
                    Priority {item.priorityScore} ({item.priorityLevel})
                  </span>
                </div>
                <p className="text-xs text-[#10B981]">
                  Recommended Vehicle: {item.recommendedVehicle}
                </p>
                <p className="text-xs text-[#A1A1AA]">{item.explanation}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </PageSection>
  );
};

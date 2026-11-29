import React, { useEffect, useState } from 'react';
import { Download, FlaskConical, Plus, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import { Hospital, WasteCategory, WasteColorCode, WasteRecord } from '../types';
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

export const WasteClassificationPage: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [categories, setCategories] = useState<WasteCategory[]>([]);
  const [records, setRecords] = useState<WasteRecord[]>([]);
  const [hospitals, setHospitals] = useState<Hospital[]>([]);
  const [loading, setLoading] = useState(true);
  const [colorFilter, setColorFilter] = useState('');

  // Classifier & Registration form state
  const [hospitalId, setHospitalId] = useState('');
  const [departmentName, setDepartmentName] = useState('Emergency & Trauma');
  const [wasteType, setWasteType] = useState('Soiled Waste');
  const [description, setDescription] = useState('');
  const [quantityKg, setQuantityKg] = useState('15');
  const [storageLocation, setStorageLocation] = useState('Ground Floor Bio-Storage Room');
  const [wasteColor, setWasteColor] = useState<WasteColorCode>('YELLOW');
  const [humanVerified, setHumanVerified] = useState(true);
  const [aiFile, setAiFile] = useState<File | null>(null);
  const [suggestion, setSuggestion] = useState<{
    suggestedCategory: WasteColorCode;
    confidence: number;
    method: string;
    isExperimental: boolean;
    segregationInstructions: string;
    handlingRequirements: string;
    matchedRules: string[];
    uncertaintyNote?: string;
  } | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [catRes, recRes, hospRes] = await Promise.all([
        api.get('/waste-categories'),
        api.get('/waste-records', { params: { wasteColor: colorFilter || undefined, limit: 25 } }),
        api.get('/hospitals', { params: { limit: 20 } })
      ]);
      setCategories(catRes.data.data || []);
      setRecords(recRes.data.data.items || []);
      const hospItems = hospRes.data.data.items || [];
      setHospitals(hospItems);
      if (!hospitalId && hospItems.length > 0) {
        setHospitalId(user?.organizationId || hospItems[0]._id);
      }
    } catch {
      showToast('Failed to load waste module', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [colorFilter]);

  const runRuleClassifier = async () => {
    try {
      const res = await api.post('/classification/rule-based', { wasteType, description });
      setSuggestion(res.data.data);
      setWasteColor(res.data.data.suggestedCategory);
      showToast('BMW 2016 rule-based suggestion ready — confirm below');
    } catch {
      showToast('Classification failed', 'error');
    }
  };

  const runExperimentalAi = async () => {
    try {
      const formData = new FormData();
      formData.append('wasteType', wasteType);
      formData.append('description', description);
      if (aiFile) formData.append('image', aiFile);
      const res = await api.post('/classification/ai-experimental', formData);
      setSuggestion(res.data.data);
      setWasteColor(res.data.data.suggestedCategory);
      showToast('Experimental AI suggestion generated — human verification required');
    } catch {
      showToast('Experimental classifier error', 'error');
    }
  };

  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(quantityKg);
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('Quantity must be greater than 0 kg', 'error');
      return;
    }
    if (!humanVerified) {
      showToast('Trained human confirmation is mandatory before registering biomedical waste', 'error');
      return;
    }
    try {
      await api.post('/waste-records', {
        hospitalId: user?.organizationId || hospitalId,
        departmentName,
        wasteColor,
        wasteType,
        description,
        quantityKg: qty,
        generatedAt: new Date().toISOString(),
        storageLocation,
        classificationSource: suggestion?.isExperimental ? 'AI_ASSISTED_EXPERIMENTAL' : 'RULE_BASED',
        aiPredictedCategory: suggestion?.suggestedCategory,
        aiConfidence: suggestion?.confidence,
        humanVerified
      });
      showToast('Biomedical waste record saved');
      setDescription('');
      loadAll();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error
          ?.message || 'Failed to save waste record';
      showToast(msg, 'error');
    }
  };

  const handleCsvExport = async () => {
    try {
      const res = await api.get('/analytics/export/csv', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'biomedical-waste-report.csv';
      a.click();
    } catch {
      showToast('CSV export failed', 'error');
    }
  };

  if (loading) return <LoadingState />;

  return (
    <PageSection>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8 text-center md:text-left">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold text-white flex items-center justify-center md:justify-start gap-2">
            <Trash2 className="h-6 w-6 text-[#E50914]" />
            <span>BMW Rules 2016 Segregation &amp; Waste Log</span>
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Schedule I compliant 4-color segregation with rule-based &amp; experimental AI assistance.
          </p>
        </div>
        <SecondaryButton onClick={handleCsvExport}>
          <Download className="h-4 w-4" />
          <span>Export CSV Report</span>
        </SecondaryButton>
      </div>

      {/* Regulatory 4-Color Guide */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-10">
        {categories.map((cat) => (
          <Card key={cat._id} className="space-y-3">
            <div className="flex items-center justify-between">
              <WasteColorBadge color={cat.color} />
              <span className="text-[11px] text-[#A1A1AA]">{cat.regulatorySchedule}</span>
            </div>
            <h3 className="text-base font-bold text-white">{cat.name}</h3>
            <p className="text-xs text-[#A1A1AA]">{cat.description}</p>
            <p className="text-xs text-white">
              <strong>Segregation:</strong> {cat.segregationInstructions}
            </p>
            <p className="text-xs text-[#A1A1AA]">
              <strong>Handling:</strong> {cat.handlingRequirements}
            </p>
          </Card>
        ))}
      </div>

      {/* Classification Engine + Registration Form */}
      <Card className="mb-10">
        <h2 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
          <FlaskConical className="h-5 w-5 text-[#E50914]" />
          <span>Classify &amp; Register Biomedical Waste</span>
        </h2>

        <form onSubmit={handleCreateRecord} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {user?.role === 'SUPER_ADMIN' && (
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">Hospital</label>
                <select
                  value={hospitalId}
                  onChange={(e) => setHospitalId(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2.5 text-sm text-white"
                >
                  {hospitals.map((h) => (
                    <option key={h._id} value={h._id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-xs text-[#A1A1AA] mb-1">Department</label>
              <input
                required
                value={departmentName}
                onChange={(e) => setDepartmentName(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#A1A1AA] mb-1">Waste Type</label>
              <input
                required
                value={wasteType}
                onChange={(e) => setWasteType(e.target.value)}
                placeholder="e.g., Needles, IV Tubing, Soiled Cotton"
                className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2.5 text-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs text-[#A1A1AA] mb-1">
                Detailed Description (used by Rule &amp; AI Classifier)
              </label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe material, contamination, or sharp components..."
                className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#A1A1AA] mb-1">
                Optional Image (Experimental AI)
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setAiFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-[#A1A1AA] file:mr-3 file:rounded-lg file:border-0 file:bg-[#0F0F0F] file:px-3 file:py-2 file:text-xs file:text-white"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <SecondaryButton type="button" onClick={runRuleClassifier}>
              <ShieldCheck className="h-4 w-4 text-[#10B981]" />
              <span>Suggest via BMW 2016 Rules</span>
            </SecondaryButton>
            <SecondaryButton type="button" onClick={runExperimentalAi}>
              <Sparkles className="h-4 w-4 text-[#FACC15]" />
              <span>Classify via Experimental AI</span>
            </SecondaryButton>
          </div>

          {suggestion && (
            <div className="rounded-xl border border-[#FACC15]/40 bg-[#0F0F0F] p-4 space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <WasteColorBadge color={suggestion.suggestedCategory} />
                <span className="text-xs font-semibold text-white">
                  Confidence: {(suggestion.confidence * 100).toFixed(0)}%
                </span>
                {suggestion.isExperimental && (
                  <span className="rounded-full bg-[#FACC15]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#FACC15]">
                    EXPERIMENTAL ESTIMATE — HUMAN VERIFICATION MANDATORY
                  </span>
                )}
              </div>
              <p className="text-xs text-[#A1A1AA]">{suggestion.segregationInstructions}</p>
              <p className="text-xs text-[#A1A1AA]">
                Rules matched: {suggestion.matchedRules.join(' | ')}
              </p>
              {suggestion.uncertaintyNote && (
                <p className="text-xs text-[#FACC15]">{suggestion.uncertaintyNote}</p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[#A1A1AA] mb-1">Confirmed Category</label>
              <select
                value={wasteColor}
                onChange={(e) => setWasteColor(e.target.value as WasteColorCode)}
                className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2.5 text-sm text-white"
              >
                <option value="YELLOW">YELLOW (Anatomical / Soiled / Pharma)</option>
                <option value="RED">RED (Contaminated Recyclable Plastics)</option>
                <option value="WHITE">WHITE (Waste Sharps / Needles)</option>
                <option value="BLUE">BLUE (Glassware / Metallic Implants)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#A1A1AA] mb-1">Quantity (kg)</label>
              <input
                required
                type="number"
                step="0.1"
                min="0.1"
                value={quantityKg}
                onChange={(e) => setQuantityKg(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#A1A1AA] mb-1">Storage Location</label>
              <input
                required
                value={storageLocation}
                onChange={(e) => setStorageLocation(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2.5 text-sm text-white"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-white cursor-pointer">
            <input
              type="checkbox"
              checked={humanVerified}
              onChange={(e) => setHumanVerified(e.target.checked)}
              className="accent-[#E50914]"
            />
            <span>
              I confirm a trained staff member has verified this biomedical waste segregation per BMW Rules 2016.
            </span>
          </label>

          <PrimaryButton type="submit">
            <Plus className="h-4 w-4" />
            <span>Register Waste Generation Record</span>
          </PrimaryButton>
        </form>
      </Card>

      {/* Records Table */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <h2 className="text-lg font-bold text-white">Waste Generation Ledger (Immutable History)</h2>
          <select
            value={colorFilter}
            onChange={(e) => setColorFilter(e.target.value)}
            className="rounded-xl border border-white/15 bg-[#0F0F0F] px-3 py-2 text-xs text-white"
          >
            <option value="">All Categories</option>
            <option value="YELLOW">YELLOW</option>
            <option value="RED">RED</option>
            <option value="WHITE">WHITE</option>
            <option value="BLUE">BLUE</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs uppercase text-[#A1A1AA]">
                <th className="py-3 pr-4">Hospital</th>
                <th className="py-3 pr-4">Department</th>
                <th className="py-3 pr-4">Category</th>
                <th className="py-3 pr-4">Waste Type</th>
                <th className="py-3 pr-4">Qty</th>
                <th className="py-3 pr-4">Verified</th>
                <th className="py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {records.map((r) => (
                <tr key={r._id}>
                  <td className="py-3 pr-4 text-xs text-[#A1A1AA]">
                    {typeof r.hospitalId === 'object' ? r.hospitalId.name : 'Hospital'}
                  </td>
                  <td className="py-3 pr-4 text-xs text-white">{r.departmentName}</td>
                  <td className="py-3 pr-4">
                    <WasteColorBadge color={r.wasteColor} />
                  </td>
                  <td className="py-3 pr-4 text-xs text-white">{r.wasteType}</td>
                  <td className="py-3 pr-4 text-xs font-semibold text-white">{r.quantityKg} kg</td>
                  <td className="py-3 pr-4 text-xs text-[#10B981]">
                    {r.humanVerified ? 'Human Verified' : 'Pending'}
                  </td>
                  <td className="py-3">
                    <StatusBadge status={r.collectionStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </PageSection>
  );
};

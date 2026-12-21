import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  FileDown,
  Copy,
  Check,
  Send,
  RefreshCw,
  AlertTriangle,
  Activity,
  Gauge,
  GitCompare,
  Terminal,
  Lightbulb,
  Filter,
  Loader2,
  Clock,
  Server,
} from 'lucide-react';
import {
  IncidentFlagType,
  IncidentQueueItem,
  TechnicalDiagnosticReport,
  TestExecution,
} from '../types';
import * as api from '../services/api';
import { NumericInput } from '../components/NumericInput';

interface IncidentReportPageProps {
  initialExecutionId?: string | null;
  history?: TestExecution[];
}

type FilterMode = 'breached' | 'all' | 'HIGH_P95' | 'LOW_RPS' | 'HIGH_ERROR';

const FLAG_META: Record<IncidentFlagType, { label: string; badgeClass: string }> = {
  HIGH_P95: {
    label: 'P95 > SLA',
    badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  },
  HIGH_AVG: {
    label: 'AVG > SLA',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  LOW_RPS: {
    label: 'LOW RPS',
    badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
  },
  HIGH_ERROR: {
    label: 'ERRORS',
    badgeClass: 'bg-red-500/25 text-red-300 border-red-500/50',
  },
  ABORTED: {
    label: 'ABORTED',
    badgeClass: 'bg-slate-600/30 text-slate-300 border-slate-500/40',
  },
  SLA_FAILED: {
    label: 'SLA FAILED',
    badgeClass: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  },
};

export const IncidentReportPage: React.FC<IncidentReportPageProps> = ({
  initialExecutionId,
  history = [],
}) => {
  const [incidents, setIncidents] = useState<IncidentQueueItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(initialExecutionId || null);
  const [baselineId, setBaselineId] = useState<string>('');
  const [minRps, setMinRps] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('volttest_incident_min_rps');
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed >= 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return 0;
  });
  const handleMinRpsChange = (val: number) => {
    const clean = Math.max(0, Number.isFinite(val) ? val : 0);
    setMinRps(clean);
    try {
      localStorage.setItem('volttest_incident_min_rps', String(clean));
    } catch {
      // ignore
    }
  };
  const [filterMode, setFilterMode] = useState<FilterMode>('breached');
  const [qaNotes, setQaNotes] = useState<string>('');
  const [envName, setEnvName] = useState<string>('Staging');
  const [serverVcpu, setServerVcpu] = useState<number>(2);
  const [serverRamGb, setServerRamGb] = useState<number>(4);
  const [includeServerSpec, setIncludeServerSpec] = useState<boolean>(true);

  const [report, setReport] = useState<TechnicalDiagnosticReport | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [sendingTelegram, setSendingTelegram] = useState(false);
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null);

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchIncidents = useCallback(async () => {
    setLoadingList(true);
    try {
      const items = await api.getIncidentReports(minRps);
      setIncidents(items);
      if (initialExecutionId && items.some((i) => i.executionId === initialExecutionId)) {
        setSelectedId(initialExecutionId);
      } else if (!selectedId && items.length > 0) {
        const firstBreached = items.find((i) => i.severity !== 'healthy') || items[0];
        setSelectedId(firstBreached.executionId);
      }
    } catch (err: any) {
      showToast(err.message || 'Gagal memuat daftar insiden SLA', false);
    } finally {
      setLoadingList(false);
    }
  }, [minRps, initialExecutionId]);

  useEffect(() => {
    fetchIncidents();
  }, [fetchIncidents, history.length]);

  useEffect(() => {
    if (initialExecutionId) {
      setSelectedId(initialExecutionId);
      setFilterMode('all');
    }
  }, [initialExecutionId]);

  const loadReport = useCallback(async () => {
    if (!selectedId) {
      setReport(null);
      return;
    }
    setLoadingReport(true);
    try {
      const data = await api.analyzeIncident(selectedId, {
        baselineId: baselineId || undefined,
        qaNotes: qaNotes || undefined,
        minRps,
        serverVcpu: includeServerSpec ? serverVcpu : undefined,
        serverRamGb: includeServerSpec ? serverRamGb : undefined,
        envName: includeServerSpec ? envName : undefined,
      });
      setReport(data);
    } catch (err: any) {
      showToast(err.message || 'Gagal menganalisa eksekusi', false);
    } finally {
      setLoadingReport(false);
    }
  }, [selectedId, baselineId, minRps, includeServerSpec, serverVcpu, serverRamGb, envName]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const filteredIncidents = useMemo(() => {
    return incidents.filter((item) => {
      if (filterMode === 'all') return true;
      if (filterMode === 'breached') return item.severity !== 'healthy' || item.flags.length > 0;
      return item.flags.includes(filterMode);
    });
  }, [incidents, filterMode]);

  const handleDownloadPdf = async () => {
    if (!selectedId) return;
    setExportingPdf(true);
    try {
      const { blob, fileName } = await api.downloadIncidentPdf({
        executionId: selectedId,
        baselineId: baselineId || undefined,
        qaNotes: qaNotes || undefined,
        minRps,
        serverVcpu: includeServerSpec ? serverVcpu : undefined,
        serverRamGb: includeServerSpec ? serverRamGb : undefined,
        envName: includeServerSpec ? envName : undefined,
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      showToast(`PDF berhasil didownload (${fileName})`, true);
    } catch (err: any) {
      showToast(err.message || 'Gagal export PDF', false);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleCopyMarkdown = () => {
    if (!report) return;
    const e = report.execution;
    const lines = [
      `## [Volttest SLA Report] ${e.scenarioName}`,
      `- **Endpoint:** \`${e.targetEndpoint}\` (\`${e.targetHost}\`)`,
      report.targetServerSpec
        ? `- **Server Spec Target:** ${report.targetServerSpec.environment} (**${report.targetServerSpec.vcpu} vCPU / ${report.targetServerSpec.ramGb} GB RAM**)`
        : '',
      `- **Status / Health:** ${e.severity.toUpperCase()} (${e.healthScore}/100) | Run ID: \`${e.id.slice(0, 8)}\``,
      `- **Metrics:** Target ${e.targetVUs} VUs | Total ${e.totalRequests.toLocaleString()} reqs | **Peak ${e.peakRps} RPS** | **P95 ${e.p95LatencyMs.toLocaleString()} ms** (Avg ${e.avgLatencyMs.toLocaleString()} ms, Max ${e.maxLatencyMs.toLocaleString()} ms) | **Error ${e.errorRatePct}%**`,
      `- **Pola Bottleneck:** ${report.queueingAnalysis.patternLabel} (+${report.queueingAnalysis.slopeMsPerVu} ms/VU)`,
      `- **Ringkasan Queueing:** ${report.queueingAnalysis.summaryText}`,
      report.targetServerSpec ? `- **Kalibrasi Server:** ${report.targetServerSpec.capacityNote}` : '',
      qaNotes.trim() ? `- **Catatan QA:** ${qaNotes.trim()}` : '',
      '',
      '### Analisis Akar Masalah',
      ...report.rootCauses.map((rc, i) => `${i + 1}. **${rc.title}:** ${rc.detail}`),
      '',
      '### Rekomendasi Tim Backend',
      ...report.recommendations.map(
        (rec) => `- **[${rec.priorityLabel}] ${rec.area}:** ${rec.detail} *(Dampak: ${rec.expectedImpact})*`,
      ),
      '',
      `> **Target Re-Test:** ${report.acceptanceCriteria.targetVUsSteps} dengan P95 < ${report.acceptanceCriteria.maxP95Ms} ms & Error <= ${report.acceptanceCriteria.maxErrorRatePct}%`,
    ].filter((l) => l !== '');

    navigator.clipboard.writeText(lines.join('\n'));
    setCopiedSummary(true);
    showToast('Ringkasan teknis Markdown berhasil disalin untuk Dev/Jira/Slack', true);
    setTimeout(() => setCopiedSummary(false), 2500);
  };

  const handleSendTelegram = async () => {
    if (!selectedId) return;
    setSendingTelegram(true);
    try {
      const res = await api.sendTelegramReport(selectedId);
      showToast(res.message || 'Laporan dikirim ke Telegram', res.success);
    } catch (err: any) {
      showToast(err.message || 'Gagal mengirim ke Telegram', false);
    } finally {
      setSendingTelegram(false);
    }
  };

  // Interactive SVG Chart renderer inside dark UI
  const renderSvgChart = (r: TechnicalDiagnosticReport) => {
    const pts = r.chartPoints;
    if (!pts || pts.length < 2) {
      return (
        <div className="py-10 text-center text-xs text-slate-400">
          Data timeline belum cukup panjang untuk membuat kurva VUs vs Latency/RPS.
        </div>
      );
    }

    const plotLeft = 56;
    const plotRight = 665;
    const plotTop = 18;
    const plotBottom = 182;
    const width = plotRight - plotLeft;
    const height = plotBottom - plotTop;

    const maxLatRaw = Math.max(
      r.slaTargets.maxP95LatencyMs * 1.4,
      ...pts.map((p) => Math.max(p.p95Ms, p.avgMs)),
      1000,
    );
    const maxLat = Math.ceil(maxLatRaw / 1000) * 1000;
    const maxRps = Math.max(10, Math.ceil((Math.max(...pts.map((p) => p.rps), 5) * 1.35) / 5) * 5);

    const toX = (idx: number) =>
      plotLeft + (pts.length === 1 ? width / 2 : (idx / (pts.length - 1)) * width);
    const toLatY = (ms: number) => plotBottom - (Math.min(maxLat, Math.max(0, ms)) / maxLat) * height;
    const toRpsY = (rps: number) => plotBottom - (Math.min(maxRps, Math.max(0, rps)) / maxRps) * height;

    const p95Poly = pts.map((p, i) => `${toX(i).toFixed(1)},${toLatY(p.p95Ms).toFixed(1)}`).join(' ');
    const avgPoly = pts.map((p, i) => `${toX(i).toFixed(1)},${toLatY(p.avgMs).toFixed(1)}`).join(' ');

    const barWidth = Math.max(4, Math.min(10, Math.floor(width / pts.length) - 2));
    const barStep = Math.max(1, Math.ceil(pts.length / 26));
    const slaY = toLatY(r.slaTargets.maxP95LatencyMs);
    const errIdx = pts.findIndex((p) => p.errorCount > 0);

    const xLabelCount = Math.min(6, pts.length);

    return (
      <svg viewBox="0 0 720 220" className="w-full h-auto block">
        <rect x={plotLeft} y={plotTop} width={width} height={height} fill="#0f1420" stroke="#28354c" strokeWidth="1" rx="4" />
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const valMs = Math.round(maxLat * ratio);
          const valRps = Math.round(maxRps * ratio);
          const y = plotBottom - ratio * height;
          const latText = valMs >= 1000 ? `${(valMs / 1000).toFixed(1)}s` : `${valMs}ms`;
          return (
            <g key={ratio}>
              {ratio > 0 && ratio < 1 && (
                <line x1={plotLeft} y1={y} x2={plotRight} y2={y} stroke="#1f293d" strokeDasharray="3,3" />
              )}
              <text x={plotLeft - 6} y={y + 3} textAnchor="end" fontSize="8.5" fill="#94a3b8">
                {latText}
              </text>
              <text x={plotRight + 6} y={y + 3} fontSize="8.5" fill="#38bdf8">
                {valRps} RPS
              </text>
            </g>
          );
        })}

        <line x1={plotLeft} y1={slaY} x2={plotRight} y2={slaY} stroke="#10b981" strokeWidth="1.3" strokeDasharray="5,3" />
        <text x={plotRight - 6} y={Math.max(plotTop + 10, slaY - 4)} textAnchor="end" fontSize="8.2" fill="#34d399" fontWeight="700">
          SLA Target: {r.slaTargets.maxP95LatencyMs.toLocaleString()} ms
        </text>

        {pts.map((p, i) => {
          if (i % barStep !== 0 && i !== pts.length - 1) return null;
          const x = toX(i) - barWidth / 2;
          const y = toRpsY(p.rps);
          const h = Math.max(1, plotBottom - y);
          return <rect key={i} x={x} y={y} width={barWidth} height={h} fill="#38bdf8" opacity="0.42" rx="1" />;
        })}

        <polyline fill="none" stroke="#f43f5e" strokeWidth="2.5" points={p95Poly} />
        <polyline fill="none" stroke="#f59e0b" strokeWidth="1.6" strokeDasharray="4,2" points={avgPoly} />

        {errIdx >= 0 && (
          <g>
            <circle cx={toX(errIdx)} cy={toLatY(pts[errIdx].p95Ms)} r="4.5" fill="#ef4444" stroke="#ffffff" strokeWidth="1.5" />
            <text
              x={Math.min(plotRight - 10, Math.max(plotLeft + 80, toX(errIdx)))}
              y={Math.max(plotTop + 12, toLatY(pts[errIdx].p95Ms) - 9)}
              textAnchor="middle"
              fontSize="8"
              fill="#fda4af"
              fontWeight="700"
            >
              Error @ {pts[errIdx].vus} VUs
            </text>
          </g>
        )}

        {Array.from({ length: xLabelCount }, (_, k) => {
          const idx = xLabelCount === 1 ? 0 : Math.round((k / (xLabelCount - 1)) * (pts.length - 1));
          const p = pts[idx];
          return (
            <text key={k} x={toX(idx)} y={199} textAnchor="middle" fontSize="8" fill="#94a3b8">
              {p.elapsed} ({p.vus} VUs)
            </text>
          );
        })}
      </svg>
    );
  };

  return (
    <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl border text-xs font-semibold shadow-2xl flex items-center space-x-2 animate-fadeIn ${
            toast.ok
              ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-950/95 border-rose-500/40 text-rose-300'
          }`}
        >
          {toast.ok ? <Check className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Top Header Banner */}
      <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-start space-x-3.5">
          <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              SLA Breach &amp; Bottleneck Incident Analyzer
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Deteksi otomatis test dengan P95 melebihi SLA, RPS rendah/plateau, atau error burst &mdash; lengkap dengan bukti log &amp; export PDF siap kirim ke tim Backend.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center space-x-2 bg-[#141721] border border-[#2a3348] rounded-xl px-3 py-1.5 text-xs">
            <span className="text-slate-400">Min RPS Target:</span>
            <NumericInput
              min={0}
              max={10000}
              value={minRps}
              onChange={handleMinRpsChange}
              aria-label="Min RPS Target"
              className="w-16 bg-[#1a2030] border border-[#323d56] rounded px-1.5 py-0.5 text-right text-cyan-300 font-mono focus:outline-none focus:border-cyan-400"
            />
          </div>
          <button
            onClick={fetchIncidents}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-[#222b3e] hover:bg-[#2a354d] border border-[#32405d] text-xs font-medium text-slate-200 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            <span>Refresh Queue</span>
          </button>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT RAIL: Incident Queue */}
        <div className="lg:col-span-4 bg-[#1a2030] border border-[#2a3348] rounded-2xl overflow-hidden shadow-xl">
          <div className="p-3.5 border-b border-[#263045] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2 text-xs font-bold text-slate-200 uppercase tracking-wider">
                <Filter className="w-3.5 h-3.5 text-cyan-400" />
                <span>Antrean Hasil Uji ({filteredIncidents.length})</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'breached', label: 'Bermasalah' },
                  { id: 'all', label: 'Semua' },
                  { id: 'HIGH_P95', label: 'P95 > SLA' },
                  { id: 'LOW_RPS', label: 'Low RPS' },
                  { id: 'HIGH_ERROR', label: 'Error' },
                ] as { id: FilterMode; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFilterMode(f.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                    filterMode === f.id
                      ? 'bg-brand-500 text-white shadow'
                      : 'bg-[#141721] text-slate-400 hover:text-slate-200 border border-[#263045]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[700px] overflow-y-auto divide-y divide-[#232c40]">
            {loadingList ? (
              <div className="p-8 text-center text-xs text-slate-400 flex flex-col items-center space-y-2">
                <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
                <span>Memindai riwayat pengujian...</span>
              </div>
            ) : filteredIncidents.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 space-y-1.5">
                <ShieldCheck className="w-7 h-7 mx-auto text-emerald-400/70" />
                <p className="font-semibold text-slate-300">Tidak ada run yang cocok dengan filter ini.</p>
                <p>Coba ubah filter ke &ldquo;Semua&rdquo; atau jalankan pengujian baru.</p>
              </div>
            ) : (
              filteredIncidents.map((item) => {
                const isSelected = selectedId === item.executionId;
                const timeStr = item.startedAt
                  ? new Date(item.startedAt).toLocaleString('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })
                  : '-';
                return (
                  <button
                    key={item.executionId}
                    onClick={() => setSelectedId(item.executionId)}
                    className={`w-full text-left p-3.5 transition-all hover:bg-[#20283c] ${
                      isSelected ? 'bg-[#212b42] border-l-4 border-l-cyan-400' : 'border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold text-white line-clamp-1">{item.scenarioName}</span>
                      <span
                        className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold font-mono ${
                          item.severity === 'critical'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : item.severity === 'warning'
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        {item.healthScore}/100
                      </span>
                    </div>

                    <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                      {item.targetEndpoint || item.scenarioId}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 font-mono">
                      <span>P95: <strong className={item.flags.includes('HIGH_P95') ? 'text-rose-400' : 'text-slate-200'}>{item.p95LatencyMs.toLocaleString()}ms</strong></span>
                      <span>Peak: <strong className={item.flags.includes('LOW_RPS') ? 'text-orange-400' : 'text-cyan-300'}>{item.peakRps} RPS</strong></span>
                      <span>Err: <strong className={item.errorRatePct > 0 ? 'text-rose-400' : 'text-slate-300'}>{item.errorRatePct}%</strong></span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 mt-2">
                      <div className="flex flex-wrap gap-1">
                        {item.flags.slice(0, 3).map((flag) => (
                          <span
                            key={flag}
                            className={`px-1.5 py-0.2 rounded border text-[9px] font-bold ${FLAG_META[flag].badgeClass}`}
                          >
                            {FLAG_META[flag].label}
                          </span>
                        ))}
                      </div>
                      <span className="text-[10px] text-slate-500 flex items-center space-x-1">
                        <Clock className="w-2.5 h-2.5" />
                        <span>{timeStr}</span>
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT PANEL: Diagnostic Report Preview & Export */}
        <div className="lg:col-span-8 space-y-4">
          {!selectedId ? (
            <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-12 text-center text-slate-400 text-sm">
              Pilih salah satu hasil uji di panel kiri untuk melihat analisis teknis dan export PDF.
            </div>
          ) : loadingReport && !report ? (
            <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-12 text-center text-slate-400 text-sm flex flex-col items-center space-y-3">
              <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
              <span>Menjalankan 4-Layer Correlation Engine...</span>
            </div>
          ) : report ? (
            <>
              {/* Action Toolbar */}
              <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3 shadow-xl">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center space-x-2 text-xs text-slate-300">
                    <GitCompare className="w-4 h-4 text-cyan-400" />
                    <span className="font-semibold">Baseline:</span>
                  </div>
                  <select
                    value={baselineId}
                    onChange={(e) => setBaselineId(e.target.value)}
                    className="bg-[#141721] border border-[#2a3348] rounded-xl px-2.5 py-1.5 text-xs text-slate-200 max-w-[260px] focus:outline-none focus:border-cyan-400"
                  >
                    <option value="">-- Tanpa Pembanding Baseline --</option>
                    {incidents
                      .filter((i) => i.executionId !== selectedId)
                      .map((i) => (
                        <option key={i.executionId} value={i.executionId}>
                          {i.scenarioName.slice(0, 32)} ({i.peakRps} RPS, P95 {i.p95LatencyMs}ms)
                        </option>
                      ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={handleCopyMarkdown}
                    className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-[#222b3e] hover:bg-[#2a364e] border border-[#334261] text-xs font-semibold text-slate-200 transition-colors"
                  >
                    {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-cyan-400" />}
                    <span>{copiedSummary ? 'Tersalin!' : 'Copy Dev Summary'}</span>
                  </button>

                  <button
                    onClick={handleSendTelegram}
                    disabled={sendingTelegram}
                    className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-xs font-semibold text-sky-300 transition-colors disabled:opacity-50"
                  >
                    {sendingTelegram ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>Telegram</span>
                  </button>

                  <button
                    onClick={handleDownloadPdf}
                    disabled={exportingPdf}
                    className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-brand-600 hover:from-cyan-400 hover:to-brand-500 text-xs font-bold text-white shadow-lg shadow-cyan-500/20 transition-all disabled:opacity-50"
                  >
                    {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                    <span>{exportingPdf ? 'Merender PDF...' : 'Download PDF Report'}</span>
                  </button>
                </div>
              </div>

              {/* Target Server Spec + QA Notes Bar */}
              <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center space-x-2 text-xs font-semibold text-slate-200">
                    <Server className="w-4 h-4 text-indigo-400" />
                    <span>Spesifikasi Server Target (Kalibrasi Kapasitas):</span>
                    <label className="flex items-center space-x-1.5 text-[11px] font-normal text-slate-400 cursor-pointer ml-1">
                      <input
                        type="checkbox"
                        checked={includeServerSpec}
                        onChange={(e) => setIncludeServerSpec(e.target.checked)}
                        className="w-3.5 h-3.5 rounded bg-[#141721] border-[#32405d] text-indigo-500"
                      />
                      <span>Aktifkan</span>
                    </label>
                  </div>

                  {includeServerSpec && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { label: 'Staging (2C / 4GB)', env: 'Staging', vcpu: 2, ram: 4 },
                        { label: 'Medium (4C / 8GB)', env: 'Staging Large', vcpu: 4, ram: 8 },
                        { label: 'Prod (8C / 16GB)', env: 'Production', vcpu: 8, ram: 16 },
                      ].map((preset) => {
                        const activePreset =
                          serverVcpu === preset.vcpu && serverRamGb === preset.ram && envName === preset.env;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              setEnvName(preset.env);
                              setServerVcpu(preset.vcpu);
                              setServerRamGb(preset.ram);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all ${
                              activePreset
                                ? 'bg-indigo-500/25 border-indigo-400/60 text-indigo-200'
                                : 'bg-[#141721] border-[#263045] text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {includeServerSpec && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div className="flex items-center space-x-1.5 bg-[#141721] border border-[#263045] rounded-xl px-2.5 py-1">
                      <span className="text-slate-400">Env:</span>
                      <input
                        type="text"
                        value={envName}
                        onChange={(e) => setEnvName(e.target.value)}
                        className="w-24 bg-transparent text-slate-200 font-semibold focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center space-x-1.5 bg-[#141721] border border-[#263045] rounded-xl px-2.5 py-1">
                      <span className="text-slate-400">vCPU:</span>
                      <NumericInput
                        min={1}
                        max={256}
                        value={serverVcpu}
                        onChange={(val) => setServerVcpu(Math.max(1, val))}
                        aria-label="Target Server vCPU"
                        className="w-12 bg-transparent text-cyan-300 font-mono font-bold text-right focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center space-x-1.5 bg-[#141721] border border-[#263045] rounded-xl px-2.5 py-1">
                      <span className="text-slate-400">RAM (GB):</span>
                      <NumericInput
                        min={1}
                        max={1024}
                        value={serverRamGb}
                        onChange={(val) => setServerRamGb(Math.max(1, val))}
                        aria-label="Target Server RAM GB"
                        className="w-12 bg-transparent text-cyan-300 font-mono font-bold text-right focus:outline-none"
                      />
                    </div>
                    <span className="text-[11px] text-slate-400">
                      Target re-test otomatis dikalibrasi untuk <strong className="text-indigo-300">{envName} ({serverVcpu} vCPU / {serverRamGb} GB)</strong>
                    </span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-[#232c40]">
                  <span className="text-xs font-semibold text-slate-300 shrink-0">Catatan QA (Ikut di PDF):</span>
                  <input
                    type="text"
                    value={qaNotes}
                    onChange={(e) => setQaNotes(e.target.value)}
                    placeholder="Contoh: Uji staging setelah deploy PR #142; fokus endpoint dashboard..."
                    className="flex-1 bg-[#141721] border border-[#2a3348] rounded-xl px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    onClick={loadReport}
                    className="px-3 py-1.5 rounded-xl bg-[#222b3e] hover:bg-[#2a354d] text-xs font-semibold text-cyan-300 border border-[#32405d] shrink-0"
                  >
                    Terapkan
                  </button>
                </div>
              </div>

              {/* Executive KPI Cards */}
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-4">
                  <div className="text-[11px] uppercase font-bold text-slate-400">Peak Throughput</div>
                  <div className={`text-2xl font-black font-mono mt-1 ${report.execution.flags.includes('LOW_RPS') ? 'text-rose-400' : 'text-cyan-400'}`}>
                    {report.execution.peakRps.toLocaleString()} RPS
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Avg {report.execution.avgRps} RPS &bull; {report.execution.totalRequests.toLocaleString()} reqs
                  </div>
                </div>

                <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-4">
                  <div className="text-[11px] uppercase font-bold text-slate-400">P95 Latency</div>
                  <div className={`text-2xl font-black font-mono mt-1 ${report.execution.flags.includes('HIGH_P95') ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {report.execution.p95LatencyMs.toLocaleString()} ms
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Avg {report.execution.avgLatencyMs.toLocaleString()} ms (SLA &lt; {report.slaTargets.maxP95LatencyMs}ms)
                  </div>
                </div>

                <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-4">
                  <div className="text-[11px] uppercase font-bold text-slate-400">Degradasi / VU</div>
                  <div className="text-2xl font-black font-mono text-amber-400 mt-1">
                    +{report.queueingAnalysis.slopeMsPerVu} ms
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Max {report.execution.maxLatencyMs.toLocaleString()} ms @ {report.execution.targetVUs} VUs
                  </div>
                </div>

                <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-4">
                  <div className="text-[11px] uppercase font-bold text-slate-400">Error &amp; Cache</div>
                  <div className={`text-2xl font-black font-mono mt-1 ${report.execution.errorRatePct > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {report.execution.errorRatePct}% Err
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1 truncate">
                    Cache: <code className="text-cyan-300">{report.evidence.cacheStatus}</code>
                  </div>
                </div>
              </div>

              {/* Queueing Verdict Callout */}
              <div className="bg-[#161e2f] border border-cyan-500/30 rounded-2xl p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2 text-sm font-bold text-cyan-300">
                    <Gauge className="w-4 h-4" />
                    <span>{report.queueingAnalysis.patternLabel}</span>
                  </div>
                  <span className="text-xs font-mono text-slate-400">
                    Endpoint: <code className="text-slate-200">{report.execution.targetEndpoint}</code>
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{report.queueingAnalysis.summaryText}</p>
              </div>

              {/* Calibrated Server Capacity Callout */}
              {report.targetServerSpec && (
                <div className="bg-[#161a2e] border border-indigo-500/35 rounded-2xl p-4 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center space-x-2 text-sm font-bold text-indigo-300">
                      <Server className="w-4 h-4" />
                      <span>
                        Kalibrasi Kapasitas Server ({report.targetServerSpec.environment}: {report.targetServerSpec.vcpu} vCPU / {report.targetServerSpec.ramGb} GB RAM)
                      </span>
                    </div>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/40 text-indigo-200">
                      Target Re-Test: {report.targetServerSpec.calibratedVUsSteps}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{report.targetServerSpec.capacityNote}</p>
                </div>
              )}

              {/* Baseline Comparison Table */}
              {report.baselineComparison && (
                <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-4 space-y-3">
                  <div className="flex items-center space-x-2 text-sm font-bold text-white">
                    <GitCompare className="w-4 h-4 text-cyan-400" />
                    <span>Perbandingan Dengan Baseline Run</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#2a3348] text-slate-400">
                          <th className="py-2 pr-3">Metrik</th>
                          <th className="py-2 px-3">Baseline ({report.baselineComparison.executionId.slice(0, 8)})</th>
                          <th className="py-2 px-3">Saat Ini ({report.execution.id.slice(0, 8)})</th>
                          <th className="py-2 pl-3 text-right">Delta</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#232c40] font-mono">
                        <tr>
                          <td className="py-2 pr-3 font-sans text-slate-300">Peak RPS</td>
                          <td className="py-2 px-3">{report.baselineComparison.peakRps.toLocaleString()} RPS</td>
                          <td className="py-2 px-3">{report.execution.peakRps.toLocaleString()} RPS</td>
                          <td className="py-2 pl-3 text-right text-amber-300">
                            {report.baselineComparison.rpsDeltaPct >= 0 ? '+' : ''}{report.baselineComparison.rpsDeltaPct}%
                          </td>
                        </tr>
                        <tr>
                          <td className="py-2 pr-3 font-sans text-slate-300">P95 Latency</td>
                          <td className="py-2 px-3">{report.baselineComparison.p95LatencyMs.toLocaleString()} ms</td>
                          <td className="py-2 px-3 text-rose-400">{report.execution.p95LatencyMs.toLocaleString()} ms</td>
                          <td className="py-2 pl-3 text-right text-rose-400">
                            {report.baselineComparison.latencyDeltaPct >= 0 ? '+' : ''}{report.baselineComparison.latencyDeltaPct}%
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs text-slate-400">{report.baselineComparison.summaryNote}</p>
                </div>
              )}

              {/* VUs vs Latency & RPS Curve */}
              <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center space-x-2 text-sm font-bold text-white">
                    <Activity className="w-4 h-4 text-rose-400" />
                    <span>Kurva Degradasi Latency &amp; Plafon Throughput</span>
                  </div>
                  <div className="flex items-center space-x-3 text-[11px] text-slate-400">
                    <span className="flex items-center space-x-1"><span className="w-2.5 h-0.5 bg-rose-500 inline-block" /><span>P95 Latency</span></span>
                    <span className="flex items-center space-x-1"><span className="w-2.5 h-0.5 bg-amber-500 inline-block" /><span>Avg Latency</span></span>
                    <span className="flex items-center space-x-1"><span className="w-2.5 h-2 bg-cyan-400/60 inline-block rounded-sm" /><span>RPS</span></span>
                  </div>
                </div>
                {renderSvgChart(report)}
              </div>

              {/* Step Isolation & Timeline Samples */}
              {report.stepIsolation.length > 0 && (
                <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-4 space-y-2.5">
                  <div className="text-sm font-bold text-white">Isolasi Performa per Step / Endpoint</div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-[#2a3348] text-slate-400">
                          <th className="py-2 pr-3">Step</th>
                          <th className="py-2 px-2">Tipe</th>
                          <th className="py-2 px-2 text-right">Samples</th>
                          <th className="py-2 px-2 text-right">Avg (ms)</th>
                          <th className="py-2 px-2 text-right">Max (ms)</th>
                          <th className="py-2 pl-2 text-right">Errors</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#232c40]">
                        {report.stepIsolation.map((s, idx) => (
                          <tr key={idx}>
                            <td className="py-2 pr-3">
                              <div className="font-semibold text-slate-200">{s.stepName}</div>
                              <div className="text-[11px] font-mono text-slate-400 truncate max-w-[340px]">
                                {s.method} {s.url}
                              </div>
                            </td>
                            <td className="py-2 px-2">
                              <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${s.isSetupStep ? 'bg-cyan-500/15 text-cyan-300' : 'bg-indigo-500/15 text-indigo-300'}`}>
                                {s.isSetupStep ? 'Setup / Auth' : 'Feature'}
                              </span>
                            </td>
                            <td className="py-2 px-2 text-right font-mono">{s.sampleCount}</td>
                            <td className="py-2 px-2 text-right font-mono">{s.avgMs.toLocaleString()}</td>
                            <td className={`py-2 px-2 text-right font-mono font-bold ${s.maxMs > report.slaTargets.maxP95LatencyMs ? 'text-rose-400' : 'text-emerald-400'}`}>
                              {s.maxMs.toLocaleString()}
                            </td>
                            <td className={`py-2 pl-2 text-right font-mono ${s.errorCount > 0 ? 'text-rose-400 font-bold' : 'text-slate-400'}`}>
                              {s.errorCount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Evidence & Traces */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center space-x-2 text-sm font-bold text-white">
                    <Terminal className="w-4 h-4 text-cyan-400" />
                    <span>Bukti Respons &amp; Headers (Sampel Terlambat)</span>
                  </div>
                  {report.evidence.slowestSuccessSample ? (
                    <pre className="bg-[#0f1420] border border-[#263045] rounded-xl p-3 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-64 whitespace-pre-wrap break-all">
                      {`HTTP ${report.evidence.slowestSuccessSample.statusCode} • ${report.evidence.slowestSuccessSample.durationMs.toLocaleString()} ms\n${report.evidence.slowestSuccessSample.method} ${report.evidence.slowestSuccessSample.url}\n\nHeaders:\n${JSON.stringify(report.evidence.slowestSuccessSample.headers, null, 2)}${report.evidence.slowestSuccessSample.bodySnippet ? `\n\nBody:\n${report.evidence.slowestSuccessSample.bodySnippet}` : ''}`}
                    </pre>
                  ) : (
                    <p className="text-xs text-slate-400">Tidak ada sampel respons sukses tercatat pada log.</p>
                  )}
                </div>

                <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center space-x-2 text-sm font-bold text-white">
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                    <span>Trace Error &amp; Temuan Header</span>
                  </div>
                  {report.evidence.firstErrorSample ? (
                    <pre className="bg-[#191118] border border-rose-500/30 rounded-xl p-3 text-[11px] font-mono text-rose-200 overflow-x-auto max-h-40 whitespace-pre-wrap break-all">
                      {`Status: ${report.evidence.firstErrorSample.statusCode === 0 ? 'ERR (0)' : `HTTP ${report.evidence.firstErrorSample.statusCode}`} @ ${report.evidence.firstErrorSample.durationMs.toLocaleString()} ms\n${report.evidence.firstErrorSample.errorMessage || report.evidence.firstErrorSample.bodySnippet || 'Error response'}`}
                    </pre>
                  ) : (
                    <div className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 rounded-xl p-3">
                      Tidak ada sampel error HTTP / socket timeout pada log eksekusi ini.
                    </div>
                  )}

                  {report.evidence.headerInsights.length > 0 && (
                    <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4 pt-1">
                      {report.evidence.headerInsights.map((ins, i) => (
                        <li key={i}>{ins}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Root Causes & Recommendations */}
              <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl p-4 space-y-4">
                <div>
                  <div className="flex items-center space-x-2 text-sm font-bold text-white mb-2">
                    <ShieldAlert className="w-4 h-4 text-rose-400" />
                    <span>Analisis Akar Masalah (Root Cause)</span>
                  </div>
                  <ol className="space-y-2 list-decimal pl-5 text-xs text-slate-300">
                    {report.rootCauses.map((rc, i) => (
                      <li key={i}>
                        <strong className="text-white">{rc.title}:</strong> {rc.detail}
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="border-t border-[#263045] pt-4">
                  <div className="flex items-center space-x-2 text-sm font-bold text-white mb-2.5">
                    <Lightbulb className="w-4 h-4 text-amber-400" />
                    <span>Rekomendasi Optimasi Prioritas Tim Backend</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#2a3348] text-slate-400">
                          <th className="py-2 pr-3">Prioritas</th>
                          <th className="py-2 px-3">Area Perbaikan</th>
                          <th className="py-2 px-3">Detail Teknis</th>
                          <th className="py-2 pl-3">Dampak</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#232c40]">
                        {report.recommendations.map((rec, i) => (
                          <tr key={i}>
                            <td className="py-2.5 pr-3 align-top">
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold whitespace-nowrap ${
                                  rec.priority === 'P0'
                                    ? 'bg-rose-600 text-white'
                                    : rec.priority === 'P1'
                                      ? 'bg-amber-600 text-white'
                                      : 'bg-cyan-600 text-white'
                                }`}
                              >
                                {rec.priorityLabel}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-white align-top">{rec.area}</td>
                            <td className="py-2.5 px-3 text-slate-300 align-top">{rec.detail}</td>
                            <td className="py-2.5 pl-3 text-emerald-300 align-top">{rec.expectedImpact}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};

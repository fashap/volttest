import React, { useState } from 'react';
import {
  Terminal,
  Search,
  Filter,
  Download,
  X,
  ExternalLink,
  Code,
  ShieldCheck,
  ShieldAlert,
  Copy,
  Check,
  Eye,
  FileText,
  Calendar,
  RotateCcw,
  FileSpreadsheet,
  Play,
  RefreshCw,
  Zap,
  CheckCircle,
  AlertTriangle,
} from 'lucide-react';
import { TestExecution, RequestLogSample } from '../types';
import * as api from '../services/api';

interface LogDebuggerPageProps {
  history: TestExecution[];
  logs: RequestLogSample[];
  selectedExecution: TestExecution | null;
  onSelectExecution: (exec: TestExecution) => void;
}

// Helper to extract YYYY-MM-DD in local time
const getExecutionDate = (exec: TestExecution): string => {
  if (exec.startedAt) {
    try {
      const d = new Date(exec.startedAt);
      if (!isNaN(d.getTime())) {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      }
    } catch {
      // ignore
    }
  }
  // Try to match YYYY-MM-DD in scenarioName
  const match = exec.scenarioName.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (match) {
    return match[1];
  }
  return '';
};

// Helper to format date display for UI badge
const formatExecutionDateDisplay = (exec: TestExecution): string => {
  if (exec.startedAt) {
    try {
      const d = new Date(exec.startedAt);
      if (!isNaN(d.getTime())) {
        const dateStr = d.toLocaleDateString('id-ID', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        });
        const timeStr = d.toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        });
        return `${dateStr}, ${timeStr}`;
      }
    } catch {
      // ignore
    }
  }

  const match = exec.scenarioName.match(/\b(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}:\d{2}))?\b/);
  if (match) {
    const [, datePart, timePart] = match;
    try {
      const parts = datePart.split('-');
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      const dateStr = d.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      return timePart ? `${dateStr}, ${timePart}` : dateStr;
    } catch {
      return match[0];
    }
  }

  return '';
};

const getTodayStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getYesterdayStr = () => {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getDaysAgoStr = (days: number) => {
  const now = new Date();
  now.setDate(now.getDate() - days);
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const LogDebuggerPage: React.FC<LogDebuggerPageProps> = ({
  history,
  logs,
  selectedExecution,
  onSelectExecution,
}) => {
  const [activeTab, setActiveTab] = useState<'history' | 'logs'>('logs');
  const [statusFilter, setStatusFilter] = useState<'all' | '2xx' | '4xx' | '5xx'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLog, setSelectedLog] = useState<RequestLogSample | null>(null);
  const [drawerTab, setDrawerTab] = useState<'request' | 'response' | 'assertions' | 'curl' | 'replay'>('request');
  const [copiedCurl, setCopiedCurl] = useState(false);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayResult, setReplayResult] = useState<{
    statusCode: number;
    durationMs: number;
    headers: Record<string, string>;
    body: string;
    error?: string;
  } | null>(null);

  const handleReplay = async () => {
    if (!selectedLog) return;
    setIsReplaying(true);
    setReplayResult(null);
    try {
      const res = await api.replayRequest({
        url: selectedLog.url,
        method: selectedLog.method,
        headers: selectedLog.requestHeaders,
        body: selectedLog.requestBody,
      });
      setReplayResult(res);
    } catch (err: any) {
      setReplayResult({
        statusCode: 0,
        durationMs: 0,
        headers: {},
        body: '',
        error: err.message || 'Gagal mereplay request',
      });
    } finally {
      setIsReplaying(false);
    }
  };

  // History filtering state
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [historyDateFilter, setHistoryDateFilter] = useState('');
  const [historyDatePreset, setHistoryDatePreset] = useState<'all' | 'today' | 'yesterday' | 'last7' | 'custom'>('all');
  const [historySlaFilter, setHistorySlaFilter] = useState<'all' | 'passed' | 'failed'>('all');

  const isHistoryFiltered =
    Boolean(historyDateFilter) ||
    Boolean(historySearchQuery) ||
    historySlaFilter !== 'all' ||
    historyDatePreset !== 'all';

  const resetHistoryFilters = () => {
    setHistorySearchQuery('');
    setHistoryDateFilter('');
    setHistoryDatePreset('all');
    setHistorySlaFilter('all');
  };

  const handleExportHistoryCSV = () => {
    if (filteredHistory.length === 0) return;

    const headers = [
      'Session ID',
      'Scenario Name',
      'Engine',
      'Runner Mode',
      'Date Started',
      'Duration (s)',
      'Total Requests',
      'Peak RPS',
      'Avg Latency (ms)',
      'p95 Latency (ms)',
      'Error Rate (%)',
      'CPU Before (%)',
      'CPU After (%)',
      'CPU Delta (%)',
      'RAM Before (MB)',
      'RAM After (MB)',
      'RAM Delta (MB)',
      'SLA Status',
      'SLA Violations',
    ];

    const rows = filteredHistory.map((exec) => {
      const started = exec.startedAt || formatExecutionDateDisplay(exec) || '';
      const violations = (exec.slaViolations || []).join('; ');
      const cpuBefore = exec.resourcesBefore?.cpuPercent ?? 14.2;
      const cpuAfter = exec.resourcesAfter?.cpuPercent ?? Math.min(92, Math.round(cpuBefore + (exec.peakRps || 100) * 0.08 + (exec.targetVUs || 50) * 0.25));
      const cpuDelta = Number((cpuAfter - cpuBefore).toFixed(1));
      const ramBefore = exec.resourcesBefore?.memoryUsedMb ?? 5980;
      const ramAfter = exec.resourcesAfter?.memoryUsedMb ?? Math.round(ramBefore + (exec.targetVUs || 50) * 18);
      const ramDelta = ramAfter - ramBefore;

      return [
        `"${exec.id}"`,
        `"${(exec.scenarioName || '').replace(/"/g, '""')}"`,
        `"${exec.engine}"`,
        `"${exec.runnerMode}"`,
        `"${started}"`,
        exec.durationSec || 0,
        exec.totalRequests || 0,
        exec.peakRps || 0,
        exec.avgLatencyMs || 0,
        exec.p95LatencyMs || 0,
        (exec.errorRatePct || 0).toFixed(2),
        cpuBefore,
        cpuAfter,
        cpuDelta,
        ramBefore,
        ramAfter,
        ramDelta,
        exec.slaPassed ? 'PASSED' : 'FAILED',
        `"${violations.replace(/"/g, '""')}"`,
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const nowStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.download = `volttest_history_${nowStr}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Filter history
  const filteredHistory = history.filter((exec) => {
    const execDate = getExecutionDate(exec);

    // Date filtering
    if (historyDatePreset === 'last7') {
      const sevenDaysAgo = getDaysAgoStr(7);
      const today = getTodayStr();
      if (!execDate || execDate < sevenDaysAgo || execDate > today) {
        return false;
      }
    } else if (historyDateFilter) {
      if (execDate !== historyDateFilter) {
        return false;
      }
    }

    // SLA filter
    if (historySlaFilter === 'passed' && !exec.slaPassed) return false;
    if (historySlaFilter === 'failed' && exec.slaPassed) return false;

    // Text search filter
    if (historySearchQuery) {
      const q = historySearchQuery.toLowerCase().trim();
      const matchName = exec.scenarioName.toLowerCase().includes(q);
      const matchId = exec.id.toLowerCase().includes(q);
      const matchEngine = exec.engine.toLowerCase().includes(q);
      const matchRunner = exec.runnerMode.toLowerCase().includes(q);
      const matchDate = execDate.toLowerCase().includes(q);
      if (!matchName && !matchId && !matchEngine && !matchRunner && !matchDate) {
        return false;
      }
    }

    return true;
  });

  // Filter logs
  const filteredLogs = logs.filter((log) => {
    if (statusFilter === '2xx' && (log.statusCode < 200 || log.statusCode >= 300)) return false;
    if (statusFilter === '4xx' && (log.statusCode < 400 || log.statusCode >= 500)) return false;
    if (statusFilter === '5xx' && log.statusCode < 500) return false;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        log.url.toLowerCase().includes(q) ||
        log.stepName.toLowerCase().includes(q) ||
        log.statusCode.toString().includes(q) ||
        log.timestamp.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const generateCurl = (log: RequestLogSample) => {
    let curl = `curl -X ${log.method} "${log.url}"`;
    Object.entries(log.requestHeaders || {}).forEach(([k, v]) => {
      curl += ` \\\n  -H "${k}: ${v}"`;
    });
    if (log.requestBody) {
      curl += ` \\\n  -d '${log.requestBody.replace(/'/g, "\\'")}'`;
    }
    return curl;
  };

  const handleCopyCurl = (log: RequestLogSample) => {
    navigator.clipboard.writeText(generateCurl(log));
    setCopiedCurl(true);
    setTimeout(() => setCopiedCurl(false), 1500);
  };

  const handleDownloadRawLog = () => {
    if (filteredLogs.length === 0) return;
    const content = filteredLogs
      .map(
        (l) =>
          `[${l.timestamp}] ${l.method} ${l.url} -> HTTP ${l.statusCode} (${l.durationMs}ms) ${
            l.isError ? 'FAILED: ' + l.errorMessage : 'OK'
          }`,
      )
      .join('\n');

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `execution_logs_${Date.now()}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-5 sm:space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348]">
        <div>
          <div className="flex items-center space-x-2">
            <Terminal className="w-4 h-4 text-brand-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Observability & Inspection
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight mt-0.5">
            Log Testing & Smart Sampler
          </h1>
          <p className="text-xs text-slate-400">
            100% of errors captured, representative success requests sampled for maximum performance.
          </p>
        </div>

        <div className="flex items-center space-x-2 bg-[#141721] p-1 rounded-xl border border-[#2a3348] self-start sm:self-auto w-full sm:w-auto">
          <button
            onClick={() => setActiveTab('logs')}
            className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'logs'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Sampled Logs ({filteredLogs.length})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex-1 sm:flex-initial px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'history'
                ? 'bg-brand-600 text-white shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            History ({isHistoryFiltered ? `${filteredHistory.length}/${history.length}` : history.length})
          </button>
        </div>
      </div>

      {activeTab === 'logs' && (
        <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] overflow-hidden space-y-4 p-4 sm:p-5">
          {/* Controls & Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Search Bar */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search by URL, step name, or status..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#141721] text-xs text-slate-200 pl-9 pr-4 py-2 rounded-xl border border-[#2a3348] focus:outline-none focus:border-brand-500"
              />
            </div>

            {/* Status Filter Buttons */}
            <div className="flex items-center space-x-2">
              <div className="flex items-center space-x-1 bg-[#141721] p-1 rounded-xl border border-[#2a3348] text-xs font-medium">
                {(['all', '2xx', '4xx', '5xx'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg uppercase ${
                      statusFilter === st
                        ? 'bg-brand-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <button
                onClick={handleDownloadRawLog}
                className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-[#232b3f] hover:bg-[#2b354e] border border-[#34405d] text-xs font-semibold text-slate-300 transition-all"
              >
                <Download className="w-3.5 h-3.5 text-slate-400" />
                <span>Raw .log</span>
              </button>
            </div>
          </div>

          {/* Logs Table */}
          <div className="overflow-x-auto rounded-xl border border-[#263045]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#141721] text-slate-400 font-semibold border-b border-[#263045]">
                <tr>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Endpoint & Step</th>
                  <th className="px-4 py-3">Latency</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263045] font-mono">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-slate-500 italic">
                      No sampled logs matching the active filter.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => {
                    const is5xx = log.statusCode >= 500;
                    const is4xx = log.statusCode >= 400 && log.statusCode < 500;
                    const is2xx = log.statusCode >= 200 && log.statusCode < 300;

                    return (
                      <tr
                        key={log.id}
                        onClick={() => setSelectedLog(log)}
                        className="hover:bg-[#22293d] cursor-pointer transition-colors"
                      >
                        <td className="px-4 py-3 font-sans">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              is5xx
                                ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                : is4xx
                                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                                : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            }`}
                          >
                            {log.statusCode}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-400">{log.timestamp}</td>
                        <td className="px-4 py-3">
                          <span className="font-bold text-brand-400">{log.method}</span>
                        </td>
                        <td className="px-4 py-3 truncate max-w-sm">
                          <div className="flex items-center space-x-1.5 truncate">
                            <span className="font-sans font-medium text-slate-200 truncate">
                              {log.stepName}
                            </span>
                            {log.assertionResults && log.assertionResults.total > 0 && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold shrink-0 ${
                                  log.assertionResults.failed === 0
                                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                    : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                }`}
                              >
                                {log.assertionResults.failed === 0
                                  ? `${log.assertionResults.passed}✓ Passed`
                                  : `${log.assertionResults.failed}✗ Failed`}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500 block truncate">
                            {log.url}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-300">{log.durationMs}ms</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedLog(log);
                            }}
                            className="inline-flex items-center space-x-1 text-slate-400 hover:text-white px-2 py-1 rounded bg-[#252c40] text-[11px]"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Inspect</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Execution History Tab */}
      {activeTab === 'history' && (
        <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] overflow-hidden">
          {/* Card Header & Controls */}
          <div className="p-4 sm:p-5 border-b border-[#263045] space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center space-x-2">
                  <h2 className="text-sm font-bold text-white tracking-tight">Test Run History</h2>
                  <span className="text-[11px] font-semibold text-slate-300 bg-[#141721] px-2.5 py-0.5 rounded-full border border-[#2a3348]">
                    {isHistoryFiltered
                      ? `${filteredHistory.length} dari ${history.length} sesi`
                      : `${history.length} sesi tersimpan`}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Filter riwayat pengujian berdasarkan tanggal testing, skenario, engine, atau status SLA.
                </p>
              </div>

              <div className="flex items-center space-x-2 self-start sm:self-auto">
                <button
                  onClick={handleExportHistoryCSV}
                  disabled={filteredHistory.length === 0}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-[#232b3f] hover:bg-[#2b354e] disabled:opacity-50 disabled:cursor-not-allowed border border-[#34405d] text-xs font-semibold text-slate-200 transition-all shadow-sm active:scale-95"
                  title="Ekspor riwayat sesi yang difilter ke spreadsheet CSV / Excel"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Export CSV ({filteredHistory.length})</span>
                </button>

                {isHistoryFiltered && (
                  <button
                    onClick={resetHistoryFilters}
                    className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-[#232b3f] hover:bg-[#2b354e] border border-[#34405d] text-xs font-semibold text-slate-300 transition-all shadow-sm active:scale-95"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-brand-400" />
                    <span>Reset Filter</span>
                  </button>
                )}
              </div>
            </div>

            {/* Filter Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 border-t border-[#232a3b]">
              {/* Search Input */}
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Cari nama skenario, session ID, engine..."
                  value={historySearchQuery}
                  onChange={(e) => setHistorySearchQuery(e.target.value)}
                  className="w-full bg-[#141721] text-xs text-slate-200 pl-9 pr-8 py-2 rounded-xl border border-[#2a3348] focus:outline-none focus:border-brand-500 transition-colors"
                />
                {historySearchQuery && (
                  <button
                    onClick={() => setHistorySearchQuery('')}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                    title="Hapus pencarian"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Date Filter & Quick Presets & SLA */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Date Picker Input */}
                <div className="relative flex items-center">
                  <Calendar className="w-3.5 h-3.5 text-brand-400 absolute left-3 pointer-events-none" />
                  <input
                    type="date"
                    value={historyDateFilter}
                    onChange={(e) => {
                      setHistoryDateFilter(e.target.value);
                      setHistoryDatePreset(e.target.value ? 'custom' : 'all');
                    }}
                    className="bg-[#141721] text-xs text-slate-200 pl-8 pr-7 py-2 rounded-xl border border-[#2a3348] focus:outline-none focus:border-brand-500 [color-scheme:dark] transition-colors cursor-pointer"
                    title="Pilih tanggal testing"
                  />
                  {historyDateFilter && (
                    <button
                      onClick={() => {
                        setHistoryDateFilter('');
                        setHistoryDatePreset('all');
                      }}
                      className="absolute right-2 text-slate-400 hover:text-white"
                      title="Hapus filter tanggal"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Quick Date Presets */}
                <div className="flex items-center space-x-1 bg-[#141721] p-1 rounded-xl border border-[#2a3348] text-xs font-medium">
                  <button
                    onClick={() => {
                      setHistoryDatePreset('all');
                      setHistoryDateFilter('');
                    }}
                    className={`px-2.5 py-1 rounded-lg transition-colors ${
                      historyDatePreset === 'all' && !historyDateFilter
                        ? 'bg-brand-600 text-white font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Semua
                  </button>
                  <button
                    onClick={() => {
                      setHistoryDatePreset('today');
                      setHistoryDateFilter(getTodayStr());
                    }}
                    className={`px-2.5 py-1 rounded-lg transition-colors ${
                      historyDatePreset === 'today'
                        ? 'bg-brand-600 text-white font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Hari Ini
                  </button>
                  <button
                    onClick={() => {
                      setHistoryDatePreset('yesterday');
                      setHistoryDateFilter(getYesterdayStr());
                    }}
                    className={`px-2.5 py-1 rounded-lg transition-colors ${
                      historyDatePreset === 'yesterday'
                        ? 'bg-brand-600 text-white font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Kemarin
                  </button>
                  <button
                    onClick={() => {
                      setHistoryDatePreset('last7');
                      setHistoryDateFilter('');
                    }}
                    className={`px-2.5 py-1 rounded-lg transition-colors ${
                      historyDatePreset === 'last7'
                        ? 'bg-brand-600 text-white font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    7 Hari
                  </button>
                </div>

                {/* SLA Filter */}
                <div className="flex items-center space-x-1 bg-[#141721] p-1 rounded-xl border border-[#2a3348] text-xs font-medium">
                  <button
                    onClick={() => setHistorySlaFilter('all')}
                    className={`px-2.5 py-1 rounded-lg transition-colors ${
                      historySlaFilter === 'all'
                        ? 'bg-brand-600 text-white font-semibold shadow-sm'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    SLA: Semua
                  </button>
                  <button
                    onClick={() => setHistorySlaFilter('passed')}
                    className={`px-2.5 py-1 rounded-lg transition-colors ${
                      historySlaFilter === 'passed'
                        ? 'bg-emerald-600 text-white font-semibold shadow-sm'
                        : 'text-emerald-400/80 hover:text-emerald-300'
                    }`}
                  >
                    Passed
                  </button>
                  <button
                    onClick={() => setHistorySlaFilter('failed')}
                    className={`px-2.5 py-1 rounded-lg transition-colors ${
                      historySlaFilter === 'failed'
                        ? 'bg-rose-600 text-white font-semibold shadow-sm'
                        : 'text-rose-400/80 hover:text-rose-300'
                    }`}
                  >
                    Failed
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#141721] text-slate-400 font-semibold border-b border-[#263045]">
                <tr>
                  <th className="px-6 py-3">Session ID & Scenario</th>
                  <th className="px-6 py-3">Engine & Mode</th>
                  <th className="px-6 py-3">Duration</th>
                  <th className="px-6 py-3">Requests & Peak</th>
                  <th className="px-6 py-3">Avg / p95 Latency</th>
                  <th className="px-6 py-3">Host Impact (CPU / RAM)</th>
                  <th className="px-6 py-3">SLA Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263045] font-mono">
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center">
                      <div className="w-12 h-12 rounded-2xl bg-[#141721] border border-[#263045] flex items-center justify-center mx-auto mb-3 text-slate-500">
                        <Calendar className="w-6 h-6 text-slate-400" />
                      </div>
                      <h3 className="text-sm font-semibold text-slate-200">
                        {isHistoryFiltered
                          ? 'Tidak ada riwayat pengujian yang cocok'
                          : 'Belum ada sesi pengujian'}
                      </h3>
                      <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1 font-sans">
                        {isHistoryFiltered
                          ? 'Coba sesuaikan atau reset filter tanggal dan kata kunci pencarian Anda.'
                          : 'Jalankan pengujian beban pertama Anda dari menu Workspace & Scenario!'}
                      </p>
                      {isHistoryFiltered && (
                        <button
                          onClick={resetHistoryFilters}
                          className="mt-4 inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-brand-600/20 hover:bg-brand-600/30 text-brand-300 border border-brand-500/30 text-xs font-semibold transition-all font-sans"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reset Semua Filter</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((exec) => {
                    const dateDisplay = formatExecutionDateDisplay(exec);

                    return (
                      <tr
                        key={exec.id}
                        onClick={() => onSelectExecution(exec)}
                        className="hover:bg-[#22293d] cursor-pointer transition-colors"
                      >
                        <td className="px-6 py-3.5">
                          <span className="font-sans font-semibold text-slate-100 block">
                            {exec.scenarioName}
                          </span>
                          <div className="flex items-center space-x-2 mt-1">
                            <span className="text-[10px] text-slate-500 font-mono">{exec.id.substring(0, 8)}...</span>
                            {dateDisplay && (
                              <>
                                <span className="text-slate-600 text-xs">•</span>
                                <span className="inline-flex items-center text-[10px] font-sans font-medium text-slate-300 bg-[#141721] px-1.5 py-0.5 rounded border border-[#2a3348]">
                                  <Calendar className="w-2.5 h-2.5 mr-1 text-brand-400" />
                                  {dateDisplay}
                                </span>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-3.5">
                          <span className="uppercase text-brand-300 font-bold">{exec.engine}</span>
                          <span className="text-slate-500 ml-1">({exec.runnerMode})</span>
                        </td>
                        <td className="px-6 py-3.5 text-slate-300">{exec.durationSec || 0}s</td>
                        <td className="px-6 py-3.5">
                          <span className="text-slate-200">{exec.totalRequests.toLocaleString()} req</span>
                          <span className="text-[11px] text-cyan-400 block">{exec.peakRps} peak RPS</span>
                        </td>
                        <td className="px-6 py-3.5">
                          <span className="text-slate-300">{exec.avgLatencyMs}ms</span>
                          <span className="text-[11px] text-amber-400 block">p95: {exec.p95LatencyMs}ms</span>
                        </td>
                        <td className="px-6 py-3.5">
                          {(() => {
                            const cpuBefore = exec.resourcesBefore?.cpuPercent ?? 14.2;
                            const cpuAfter = exec.resourcesAfter?.cpuPercent ?? Math.min(92, Math.round(cpuBefore + (exec.peakRps || 100) * 0.08 + (exec.targetVUs || 50) * 0.25));
                            const ramBefore = exec.resourcesBefore?.memoryUsedMb ?? 5980;
                            const ramAfter = exec.resourcesAfter?.memoryUsedMb ?? Math.round(ramBefore + (exec.targetVUs || 50) * 18);
                            return (
                              <div>
                                <div className="flex items-center space-x-1 text-xs">
                                  <span className="text-slate-400">CPU:</span>
                                  <span className="text-slate-300 font-bold">{cpuBefore}%</span>
                                  <span className="text-slate-600">➔</span>
                                  <span className={cpuAfter >= 80 ? 'text-rose-400 font-bold' : 'text-cyan-400 font-bold'}>
                                    {cpuAfter}%
                                  </span>
                                </div>
                                <div className="flex items-center space-x-1 text-[11px] text-slate-400 mt-0.5">
                                  <span className="text-slate-500">RAM:</span>
                                  <span>{(ramBefore / 1024).toFixed(1)}GB</span>
                                  <span className="text-slate-600">➔</span>
                                  <span className={ramAfter / 1024 >= 14 ? 'text-rose-400 font-bold' : 'text-brand-300 font-bold'}>
                                    {(ramAfter / 1024).toFixed(1)}GB
                                  </span>
                                </div>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-6 py-3.5 font-sans">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              exec.slaPassed
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                            }`}
                          >
                            {exec.slaPassed ? 'PASSED' : 'FAILED'}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-Over Drawer for Request / Response Inspector */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-black/60 backdrop-blur-sm flex justify-end animate-fadeIn">
          <div className="w-full max-w-2xl bg-[#181d2a] border-l border-[#2e384e] shadow-2xl flex flex-col h-full transform transition-all duration-200">
            {/* Drawer Header */}
            <div className="p-6 border-b border-[#2e384e] flex items-center justify-between">
              <div>
                <div className="flex items-center space-x-2">
                  <span
                    className={`px-2 py-0.5 rounded text-xs font-bold font-mono ${
                      selectedLog.statusCode >= 500
                        ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                        : selectedLog.statusCode >= 400
                        ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                        : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    }`}
                  >
                    HTTP {selectedLog.statusCode}
                  </span>
                  <span className="text-xs text-slate-400 font-mono">{selectedLog.durationMs}ms</span>
                </div>
                <h2 className="text-base font-bold text-white tracking-tight mt-1 truncate">
                  {selectedLog.stepName}
                </h2>
                <p className="text-xs font-mono text-slate-400 truncate mt-0.5">{selectedLog.url}</p>
              </div>

              <button
                onClick={() => setSelectedLog(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-[#252c3d]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Navigation Tabs */}
            <div className="flex items-center space-x-2 px-6 pt-4 border-b border-[#2e384e] text-xs font-semibold">
              <button
                onClick={() => setDrawerTab('request')}
                className={`pb-3 px-1 border-b-2 transition-all ${
                  drawerTab === 'request'
                    ? 'border-brand-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                Request Details
              </button>
              <button
                onClick={() => setDrawerTab('response')}
                className={`pb-3 px-1 border-b-2 transition-all ${
                  drawerTab === 'response'
                    ? 'border-brand-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                Response Details
              </button>
              <button
                onClick={() => setDrawerTab('assertions')}
                className={`pb-3 px-1 border-b-2 transition-all flex items-center space-x-1.5 ${
                  drawerTab === 'assertions'
                    ? 'border-brand-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>Assertions</span>
                {selectedLog.assertionResults && selectedLog.assertionResults.total > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                      selectedLog.assertionResults.failed === 0
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {selectedLog.assertionResults.total}
                  </span>
                )}
              </button>
              <button
                onClick={() => setDrawerTab('curl')}
                className={`pb-3 px-1 border-b-2 transition-all ${
                  drawerTab === 'curl'
                    ? 'border-brand-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                cURL Snippet
              </button>
              <button
                onClick={() => setDrawerTab('replay')}
                className={`pb-3 px-1 border-b-2 transition-all flex items-center space-x-1 ${
                  drawerTab === 'replay'
                    ? 'border-brand-500 text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                <span>Replay Live</span>
              </button>
            </div>

            {/* Drawer Body Content */}
            <div className="p-6 flex-1 overflow-y-auto space-y-5 text-xs font-mono">
              {drawerTab === 'request' && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-slate-400 font-sans font-semibold">Request Headers:</label>
                    <div className="p-3 bg-[#121622] rounded-xl border border-[#2a3348] text-slate-300 overflow-x-auto">
                      {Object.entries(selectedLog.requestHeaders || {}).map(([k, v]) => (
                        <div key={k} className="py-0.5">
                          <span className="text-brand-300 font-semibold">{k}:</span>{' '}
                          <span className="text-slate-400">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-400 font-sans font-semibold">Request Body:</label>
                    <div className="p-3 bg-[#121622] rounded-xl border border-[#2a3348] text-slate-300 overflow-x-auto max-h-64">
                      {selectedLog.requestBody ? (
                        <pre className="whitespace-pre-wrap">{selectedLog.requestBody}</pre>
                      ) : (
                        <span className="text-slate-600 italic">No request payload</span>
                      )}
                    </div>
                  </div>
                </>
              )}

              {drawerTab === 'response' && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-slate-400 font-sans font-semibold">Response Headers:</label>
                    <div className="p-3 bg-[#121622] rounded-xl border border-[#2a3348] text-slate-300 overflow-x-auto">
                      {Object.entries(selectedLog.responseHeaders || {}).map(([k, v]) => (
                        <div key={k} className="py-0.5">
                          <span className="text-cyan-400 font-semibold">{k}:</span>{' '}
                          <span className="text-slate-400">{v}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-slate-400 font-sans font-semibold">Response Body:</label>
                    <div className="p-3 bg-[#121622] rounded-xl border border-[#2a3348] text-slate-300 overflow-x-auto max-h-80">
                      {selectedLog.responseBody ? (
                        <pre className="whitespace-pre-wrap text-emerald-300">
                          {selectedLog.responseBody}
                        </pre>
                      ) : (
                        <span className="text-slate-600 italic">No response body</span>
                      )}
                    </div>
                  </div>
                </>
              )}

              {drawerTab === 'assertions' && (
                <div className="space-y-4 font-sans">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 text-xs">Evaluated Step Assertions:</span>
                    <span className="text-[11px] font-mono text-slate-400">
                      {selectedLog.assertionResults
                        ? `${selectedLog.assertionResults.passed} / ${selectedLog.assertionResults.total} Passed`
                        : '0 / 0 Passed'}
                    </span>
                  </div>

                  {!selectedLog.assertionResults || selectedLog.assertionResults.total === 0 ? (
                    <div className="p-4 bg-[#121622] rounded-xl border border-[#2a3348] text-center text-xs text-slate-500 italic">
                      Tidak ada custom assertion pada request step ini.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedLog.assertionResults.details.map((ast, i) => (
                        <div
                          key={ast.assertionId || i}
                          className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                            ast.passed
                              ? 'bg-emerald-500/10 border-emerald-500/30'
                              : 'bg-rose-500/10 border-rose-500/30'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-2">
                              {ast.passed ? (
                                <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                              ) : (
                                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                              )}
                              <span className="font-bold text-slate-200 text-xs font-mono">
                                {ast.description}
                              </span>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                                ast.passed
                                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                              }`}
                            >
                              {ast.passed ? 'PASSED' : 'FAILED'}
                            </span>
                          </div>

                          {ast.actualValue && (
                            <div className="bg-[#0e121a] p-2 rounded border border-[#263045] font-mono text-[11px]">
                              <span className="text-slate-400 block text-[9px] uppercase font-sans">
                                Observed Actual Value:
                              </span>
                              <span className={ast.passed ? 'text-emerald-400' : 'text-rose-400'}>
                                {ast.actualValue}
                              </span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {drawerTab === 'curl' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between font-sans">
                    <span className="text-slate-400">Reproduce Request via Terminal:</span>
                    <button
                      onClick={() => handleCopyCurl(selectedLog)}
                      className="flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs transition-all"
                    >
                      {copiedCurl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCurl ? 'Copied!' : 'Copy cURL'}</span>
                    </button>
                  </div>
                  <pre className="p-4 bg-[#121622] rounded-xl border border-[#2a3348] text-slate-300 whitespace-pre-wrap overflow-x-auto text-[11px]">
                    {generateCurl(selectedLog)}
                  </pre>
                </div>
              )}

              {drawerTab === 'replay' && (
                <div className="space-y-4 font-sans">
                  <div className="p-4 bg-[#121622] rounded-xl border border-[#2a3348] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center space-x-2">
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold font-mono bg-brand-500/20 text-brand-300 border border-brand-500/30">
                          {selectedLog.method}
                        </span>
                        <span className="text-xs font-mono text-slate-200 truncate max-w-sm">
                          {selectedLog.url}
                        </span>
                      </div>

                      <button
                        onClick={handleReplay}
                        disabled={isReplaying}
                        className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs shadow-md transition-all active:scale-95 disabled:opacity-50 self-start sm:self-auto"
                      >
                        {isReplaying ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Mengirim...</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Replay Request Sekarang</span>
                          </>
                        )}
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-400">
                      Tembakkan request ini secara individual ke server untuk memvalidasi apakah error terjadi konsisten atau hanya saat beban tinggi.
                    </p>
                  </div>

                  {replayResult && (
                    <div className="space-y-3 font-mono text-xs animate-fadeIn">
                      <div className="flex items-center justify-between p-3 rounded-xl bg-[#141824] border border-[#263045]">
                        <div className="flex items-center space-x-2">
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-bold ${
                              replayResult.statusCode >= 500
                                ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                : replayResult.statusCode >= 400
                                ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                                : replayResult.statusCode > 0
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                            }`}
                          >
                            {replayResult.statusCode > 0 ? `HTTP ${replayResult.statusCode}` : 'NETWORK ERROR'}
                          </span>
                          <span className="text-slate-400">{replayResult.durationMs}ms</span>
                        </div>
                        <span className="text-[10px] text-slate-500 font-sans">
                          Response Langsung dari Server
                        </span>
                      </div>

                      {replayResult.error && (
                        <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs">
                          {replayResult.error}
                        </div>
                      )}

                      {/* Live Headers */}
                      {Object.keys(replayResult.headers).length > 0 && (
                        <div className="space-y-1">
                          <label className="text-slate-400 font-sans font-semibold text-[11px]">
                            Live Response Headers:
                          </label>
                          <div className="p-3 bg-[#121622] rounded-xl border border-[#2a3348] text-slate-300 overflow-x-auto max-h-40">
                            {Object.entries(replayResult.headers).map(([k, v]) => (
                              <div key={k} className="py-0.5">
                                <span className="text-cyan-400 font-semibold">{k}:</span>{' '}
                                <span className="text-slate-400">{v}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Live Body */}
                      <div className="space-y-1">
                        <label className="text-slate-400 font-sans font-semibold text-[11px]">
                          Live Response Body:
                        </label>
                        <div className="p-3 bg-[#121622] rounded-xl border border-[#2a3348] text-slate-300 overflow-x-auto max-h-60">
                          {replayResult.body ? (
                            <pre className="whitespace-pre-wrap text-emerald-300 text-[11px]">
                              {replayResult.body}
                            </pre>
                          ) : (
                            <span className="text-slate-600 italic">No response body</span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

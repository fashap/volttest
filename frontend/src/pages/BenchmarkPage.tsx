import React, { useState } from 'react';
import { GitCompare, ArrowUpRight, ArrowDownRight, Minus, CheckCircle, XCircle, Search, Calendar, Cpu, Zap, Activity } from 'lucide-react';
import { TestExecution } from '../types';
import { HistoricalTrendsView } from '../components/HistoricalTrendsView';

interface BenchmarkPageProps {
  history: TestExecution[];
}

export const BenchmarkPage: React.FC<BenchmarkPageProps> = ({ history }) => {
  const [activeTab, setActiveTab] = useState<'comparator' | 'trends'>('comparator');
  const [searchQuery, setSearchQuery] = useState('');
  const [runAId, setRunAId] = useState<string>(history[0]?.id || '');
  const [runBId, setRunBId] = useState<string>(history[1]?.id || '');

  const formatRunTime = (iso?: string) => {
    if (!iso) return '';
    try {
      const d = new Date(iso);
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    } catch {
      return '';
    }
  };

  const filteredHistory = history.filter((h) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const nameMatch = h.scenarioName.toLowerCase().includes(q);
    const idMatch = h.id.toLowerCase().includes(q);
    const engineMatch = h.engine.toLowerCase().includes(q);
    return nameMatch || idMatch || engineMatch;
  });

  const runA = history.find((h) => h.id === runAId) || history[0];
  const runB = history.find((h) => h.id === runBId) || history[1];

  const calculateDelta = (valA: number, valB: number) => {
    if (!valA && !valB) return { diff: 0, pct: 0 };
    if (!valA) return { diff: valB, pct: 100 };
    const diff = valB - valA;
    const pct = Number(((diff / valA) * 100).toFixed(1));
    return { diff, pct };
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-5 sm:space-y-6">
      {/* Header & Run Selectors */}
      <div className="bg-[#1a2030] p-4 sm:p-6 rounded-2xl border border-[#2a3348] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-3 border-b border-[#263045]">
          <div>
            <div className="flex items-center space-x-2">
              <GitCompare className="w-4 h-4 text-brand-400" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Comparative &amp; Trend Analytics
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight mt-0.5">
              Performance Benchmark &amp; Historical Trends
            </h1>
            <p className="text-xs text-slate-400">
              Bandingkan dua sesi pengujian side-by-side atau pantau tren evolusi latensi &amp; heatmap SLA lintas waktu.
            </p>
          </div>

          {/* Sub-tab Navigation */}
          <div className="flex items-center space-x-1.5 bg-[#141721] p-1 rounded-xl border border-[#2a3348] text-xs font-semibold self-start md:self-auto">
            <button
              onClick={() => setActiveTab('comparator')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                activeTab === 'comparator'
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              A/B Comparison
            </button>
            <button
              onClick={() => setActiveTab('trends')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center space-x-1.5 ${
                activeTab === 'trends'
                  ? 'bg-brand-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Trends &amp; SLA Heatmap</span>
            </button>
          </div>
        </div>

        {activeTab === 'comparator' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">Pilih 2 Sesi Pengujian untuk Dibandingkan:</span>
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari sesi pengujian..."
                  className="bg-[#141721] text-xs text-slate-200 border border-[#2a3348] rounded-xl pl-8 pr-3 py-1.5 focus:outline-none focus:border-brand-500 w-48 sm:w-60 transition-all"
                />
              </div>
            </div>

            {/* Run Dropdown Selectors */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="bg-[#141721] p-3.5 rounded-xl border border-[#263045] space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="select-run-a" className="font-semibold text-slate-300 flex items-center space-x-1.5">
                <span className="w-2 h-2 rounded-full bg-cyan-400"></span>
                <span>Baseline (Run A):</span>
              </label>
              {runA && (
                <span className="text-[11px] text-cyan-400 font-mono">
                  {formatRunTime(runA.startedAt)}
                </span>
              )}
            </div>
            <select
              id="select-run-a"
              value={runA?.id || ''}
              onChange={(e) => setRunAId(e.target.value)}
              className="w-full bg-[#1a2030] text-slate-200 border border-[#2a3348] rounded-xl px-3 py-2 focus:outline-none focus:border-brand-500 text-xs font-medium"
            >
              {(filteredHistory.length > 0 ? filteredHistory : history).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.scenarioName} • {formatRunTime(h.startedAt)} [{h.targetVUs} VUs • {h.engine.toUpperCase()}]
                </option>
              ))}
            </select>
            {runA && (
              <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2 pt-1 border-t border-[#202738]">
                <span>Engine: <strong className="text-slate-200">{runA.engine.toUpperCase()}</strong></span>
                <span>•</span>
                <span>VUs: <strong className="text-slate-200">{runA.targetVUs}</strong></span>
                <span>•</span>
                <span>Requests: <strong className="text-slate-200">{runA.totalRequests}</strong></span>
                <span>•</span>
                <span className={runA.slaPassed ? 'text-emerald-400' : 'text-rose-400'}>
                  {runA.slaPassed ? '✓ SLA Passed' : '✗ SLA Failed'}
                </span>
              </div>
            )}
          </div>

          <div className="bg-[#141721] p-3.5 rounded-xl border border-[#263045] space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="select-run-b" className="font-semibold text-slate-300 flex items-center space-x-1.5">
                <span className="w-2 h-2 rounded-full bg-indigo-400"></span>
                <span>Candidate (Run B):</span>
              </label>
              {runB && (
                <span className="text-[11px] text-indigo-400 font-mono">
                  {formatRunTime(runB.startedAt)}
                </span>
              )}
            </div>
            <select
              id="select-run-b"
              value={runB?.id || ''}
              onChange={(e) => setRunBId(e.target.value)}
              className="w-full bg-[#1a2030] text-slate-200 border border-[#2a3348] rounded-xl px-3 py-2 focus:outline-none focus:border-brand-500 text-xs font-medium"
            >
              {(filteredHistory.length > 0 ? filteredHistory : history).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.scenarioName} • {formatRunTime(h.startedAt)} [{h.targetVUs} VUs • {h.engine.toUpperCase()}]
                </option>
              ))}
            </select>
            {runB && (
              <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2 pt-1 border-t border-[#202738]">
                <span>Engine: <strong className="text-slate-200">{runB.engine.toUpperCase()}</strong></span>
                <span>•</span>
                <span>VUs: <strong className="text-slate-200">{runB.targetVUs}</strong></span>
                <span>•</span>
                <span>Requests: <strong className="text-slate-200">{runB.totalRequests}</strong></span>
                <span>•</span>
                <span className={runB.slaPassed ? 'text-emerald-400' : 'text-rose-400'}>
                  {runB.slaPassed ? '✓ SLA Passed' : '✗ SLA Failed'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
      )}
    </div>

    {activeTab === 'trends' && <HistoricalTrendsView history={history} />}

    {activeTab === 'comparator' && (!runA || !runB ? (
      <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] p-8 sm:p-12 text-center text-slate-400 text-xs sm:text-sm">
        At least 2 test execution sessions are required for A/B comparison. Launch another test to compare!
      </div>
    ) : (
        <div className="space-y-6">
          {/* Comparison Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {/* Peak RPS Delta */}
            {(() => {
              const delta = calculateDelta(runA.peakRps, runB.peakRps);
              const isImproved = delta.diff > 0;
              return (
                <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-2">
                  <span className="text-xs text-slate-400">Peak RPS Delta</span>
                  <div className="flex items-center justify-between">
                    <span className="text-xl font-bold font-mono text-white">
                      {runB.peakRps} <span className="text-xs text-slate-500 font-sans">vs {runA.peakRps}</span>
                    </span>
                    <span
                      className={`flex items-center text-xs font-bold ${
                        isImproved ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isImproved ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
                      {delta.pct}%
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Avg Latency Delta */}
            {(() => {
              const delta = calculateDelta(runA.avgLatencyMs, runB.avgLatencyMs);
              const isImproved = delta.diff < 0; // lower is better
              return (
                <div className="bg-[#1a2030] p-5 rounded-2xl border border-[#2a3348] space-y-2">
                  <span className="text-xs text-slate-400">Avg Latency Delta</span>
                  <div className="flex items-center justify-between">
                    <span className="text-xl font-bold font-mono text-white">
                      {runB.avgLatencyMs}ms <span className="text-xs text-slate-500 font-sans">vs {runA.avgLatencyMs}ms</span>
                    </span>
                    <span
                      className={`flex items-center text-xs font-bold ${
                        isImproved ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isImproved ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                      {Math.abs(delta.pct)}%
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* p95 Latency Delta */}
            {(() => {
              const delta = calculateDelta(runA.p95LatencyMs, runB.p95LatencyMs);
              const isImproved = delta.diff < 0;
              return (
                <div className="bg-[#1a2030] p-5 rounded-2xl border border-[#2a3348] space-y-2">
                  <span className="text-xs text-slate-400">p95 Latency Delta</span>
                  <div className="flex items-center justify-between">
                    <span className="text-xl font-bold font-mono text-white">
                      {runB.p95LatencyMs}ms <span className="text-xs text-slate-500 font-sans">vs {runA.p95LatencyMs}ms</span>
                    </span>
                    <span
                      className={`flex items-center text-xs font-bold ${
                        isImproved ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isImproved ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                      {Math.abs(delta.pct)}%
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Error Rate Delta */}
            {(() => {
              const delta = calculateDelta(runA.errorRatePct, runB.errorRatePct);
              const isImproved = delta.diff <= 0;
              return (
                <div className="bg-[#1a2030] p-5 rounded-2xl border border-[#2a3348] space-y-2">
                  <span className="text-xs text-slate-400">Error Rate Delta</span>
                  <div className="flex items-center justify-between">
                    <span className="text-xl font-bold font-mono text-white">
                      {runB.errorRatePct}% <span className="text-xs text-slate-500 font-sans">vs {runA.errorRatePct}%</span>
                    </span>
                    <span
                      className={`flex items-center text-xs font-bold ${
                        isImproved ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {delta.diff === 0 ? <Minus className="w-4 h-4" /> : isImproved ? <ArrowDownRight className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
                      {delta.diff}%
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Detailed Side-by-Side Comparison Table */}
          <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#263045]">
              <h2 className="text-sm font-bold text-white tracking-tight">Run Metrics Comparison Table</h2>
            </div>
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#141721] text-slate-400 font-semibold border-b border-[#263045]">
                <tr>
                  <th className="px-6 py-3 font-sans">Metric Name</th>
                  <th className="px-6 py-3 font-sans text-brand-300">Baseline (Run A)</th>
                  <th className="px-6 py-3 font-sans text-cyan-300">Candidate (Run B)</th>
                  <th className="px-6 py-3 font-sans">Delta Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263045]">
                <tr>
                  <td className="px-6 py-3.5 font-sans font-medium text-slate-300">Scenario Name</td>
                  <td className="px-6 py-3.5 font-sans">{runA.scenarioName}</td>
                  <td className="px-6 py-3.5 font-sans">{runB.scenarioName}</td>
                  <td className="px-6 py-3.5 font-sans text-slate-500">-</td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-sans font-medium text-slate-300">Engine & Mode</td>
                  <td className="px-6 py-3.5 uppercase">{runA.engine} ({runA.runnerMode})</td>
                  <td className="px-6 py-3.5 uppercase">{runB.engine} ({runB.runnerMode})</td>
                  <td className="px-6 py-3.5 font-sans text-slate-500">-</td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-sans font-medium text-slate-300">Target VUs</td>
                  <td className="px-6 py-3.5">{runA.targetVUs} VUs</td>
                  <td className="px-6 py-3.5">{runB.targetVUs} VUs</td>
                  <td className="px-6 py-3.5 font-sans text-slate-400">{runB.targetVUs - runA.targetVUs} VUs</td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-sans font-medium text-slate-300">Total Requests Executed</td>
                  <td className="px-6 py-3.5">{runA.totalRequests.toLocaleString()}</td>
                  <td className="px-6 py-3.5">{runB.totalRequests.toLocaleString()}</td>
                  <td className="px-6 py-3.5 font-sans text-slate-400">
                    {runB.totalRequests - runA.totalRequests > 0 ? '+' : ''}
                    {(runB.totalRequests - runA.totalRequests).toLocaleString()}
                  </td>
                </tr>
                <tr>
                  <td className="px-6 py-3.5 font-sans font-medium text-slate-300">SLA Result</td>
                  <td className="px-6 py-3.5 font-sans">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${runA.slaPassed ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
                      {runA.slaPassed ? 'PASSED' : 'FAILED'}
                    </span>
                  </td>
                  <td className="px-6 py-3.5 font-sans">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${runB.slaPassed ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
                      {runB.slaPassed ? 'PASSED' : 'FAILED'}
                    </span>
                  </td>
                  <td className="px-6 py-3.5 font-sans text-slate-500">-</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
};

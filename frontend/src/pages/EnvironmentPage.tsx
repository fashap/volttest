import React, { useEffect, useState } from 'react';
import { Cpu, CheckCircle2, AlertTriangle, RefreshCw, Terminal, Layers, Box, HardDrive, Zap } from 'lucide-react';
import { SystemEnvironmentStatus, SystemResourceUsage } from '../types';
import { getEnvironmentStatus, getSystemResources } from '../services/api';

export const EnvironmentPage: React.FC = () => {
  const [env, setEnv] = useState<SystemEnvironmentStatus | null>(null);
  const [resources, setResources] = useState<SystemResourceUsage | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchEnv = async () => {
    setLoading(true);
    try {
      const [envData, resData] = await Promise.all([
        getEnvironmentStatus(),
        getSystemResources().catch(() => null),
      ]);
      setEnv(envData);
      if (resData) setResources(resData);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEnv();
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348]">
        <div>
          <div className="flex items-center space-x-2">
            <Cpu className="w-4 h-4 text-brand-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Host Environment Audit
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight mt-0.5">
            System & Engine Runtime Status
          </h1>
          <p className="text-xs text-slate-400">
            Real-time diagnostics of local test runners and containerization capabilities.
          </p>
        </div>

        <button
          onClick={fetchEnv}
          disabled={loading}
          className="flex items-center justify-center space-x-1.5 px-4 py-2 rounded-xl bg-[#232b3f] hover:bg-[#2b354e] border border-[#34405d] text-xs font-semibold text-slate-200 transition-all self-start sm:self-auto w-full sm:w-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Audit</span>
        </button>
      </div>

      {/* Host Hardware & Resource Utilization Widget */}
      {resources && (
        <div className="bg-[#1a2030] p-5 sm:p-6 rounded-2xl border border-[#2a3348] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#263045] pb-3">
            <div className="flex items-center space-x-2.5">
              <div className="p-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
                <Cpu className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
                  Host Machine Resources &amp; Capacity
                </h2>
                <p className="text-xs text-slate-400">
                  Live CPU &amp; RAM hardware utilization on the active test orchestrator
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-[11px] font-mono text-cyan-400 bg-cyan-950/40 px-2.5 py-1 rounded-lg border border-cyan-800/40 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></span>
                <span>Active Telemetry</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-1">
            <div className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-1">
              <span className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                <span>CPU Load</span>
              </span>
              <div className="text-2xl font-bold font-mono text-white">
                {resources.cpuPercent}%
              </div>
              <div className="w-full bg-[#1e2536] rounded-full h-1.5 overflow-hidden mt-2">
                <div
                  className="bg-cyan-400 h-full rounded-full transition-all"
                  style={{ width: `${Math.min(100, resources.cpuPercent)}%` }}
                />
              </div>
            </div>

            <div className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-1">
              <span className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-brand-400" />
                <span>RAM Terpakai</span>
              </span>
              <div className="text-2xl font-bold font-mono text-white">
                {(resources.memoryUsedMb / 1024).toFixed(1)} GB
              </div>
              <p className="text-[10px] text-slate-500 font-mono">
                {resources.memoryPercent}% dari {(resources.memoryTotalMb / 1024).toFixed(1)} GB
              </p>
            </div>

            <div className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-1">
              <span className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                <span>RAM Tersedia (Free)</span>
              </span>
              <div className="text-2xl font-bold font-mono text-emerald-400">
                {((resources.memoryTotalMb - resources.memoryUsedMb) / 1024).toFixed(1)} GB
              </div>
              <p className="text-[10px] text-slate-500 font-mono">
                {resources.memoryTotalMb - resources.memoryUsedMb} MB headspace
              </p>
            </div>

            <div className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-1">
              <span className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-purple-400" />
                <span>Total Kapasitas RAM</span>
              </span>
              <div className="text-2xl font-bold font-mono text-purple-300">
                {(resources.memoryTotalMb / 1024).toFixed(1)} GB
              </div>
              <p className="text-[10px] text-slate-500 font-mono">
                {resources.memoryTotalMb} MB Physical RAM
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Grid of Tools */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* k6 Card */}
        <div className="bg-[#1a2030] p-6 rounded-2xl border border-[#2a3348] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400 font-bold text-lg">
                k6
              </div>
              <div>
                <h2 className="text-base font-bold text-white tracking-tight">k6 CLI Runner</h2>
                <p className="text-xs text-slate-400">Go-based high concurrency engine</p>
              </div>
            </div>

            <span
              className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-bold ${
                env?.k6Installed
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
              }`}
            >
              {env?.k6Installed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              <span>{env?.k6Installed ? 'INSTALLED' : 'NOT FOUND'}</span>
            </span>
          </div>

          <div className="p-3 bg-[#121622] rounded-xl border border-[#263045] font-mono text-xs text-slate-300">
            <div className="text-[11px] text-slate-500 mb-1 font-sans">Binary Version:</div>
            <div>{env?.k6Version || 'k6 binary not detected in PATH'}</div>
          </div>
        </div>

        {/* Locust Card */}
        <div className="bg-[#1a2030] p-6 rounded-2xl border border-[#2a3348] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold text-lg">
                🦟
              </div>
              <div>
                <h2 className="text-base font-bold text-white tracking-tight">Locust Runner</h2>
                <p className="text-xs text-slate-400">Python-based distributed user behavior</p>
              </div>
            </div>

            <span
              className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-bold ${
                env?.locustInstalled
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
              }`}
            >
              {env?.locustInstalled ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              <span>{env?.locustInstalled ? 'INSTALLED' : 'NOT FOUND'}</span>
            </span>
          </div>

          <div className="p-3 bg-[#121622] rounded-xl border border-[#263045] font-mono text-xs text-slate-300">
            <div className="text-[11px] text-slate-500 mb-1 font-sans">Package Version:</div>
            <div>{env?.locustVersion || 'Locust not detected in Python environment'}</div>
          </div>
        </div>

        {/* Node.js & Runtime */}
        <div className="bg-[#1a2030] p-6 rounded-2xl border border-[#2a3348] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-green-500/10 border border-green-500/30 flex items-center justify-center text-green-400 font-bold text-lg">
                Node
              </div>
              <div>
                <h2 className="text-base font-bold text-white tracking-tight">Node.js & Python Runtimes</h2>
                <p className="text-xs text-slate-400">Host execution environment</p>
              </div>
            </div>

            <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
              READY
            </span>
          </div>

          <div className="p-3 bg-[#121622] rounded-xl border border-[#263045] font-mono text-xs text-slate-300 space-y-1">
            <div>
              <span className="text-slate-500 font-sans">Node:</span> {env?.nodeVersion || 'N/A'}
            </div>
            <div>
              <span className="text-slate-500 font-sans">Python:</span> {env?.pythonVersion || 'N/A'}
            </div>
          </div>
        </div>

        {/* Docker Card */}
        <div className="bg-[#1a2030] p-6 rounded-2xl border border-[#2a3348] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 font-bold text-lg">
                <Box className="w-5 h-5 text-cyan-400" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white tracking-tight">Docker Engine</h2>
                <p className="text-xs text-slate-400">Containerized runner isolation</p>
              </div>
            </div>

            <span
              className={`flex items-center space-x-1 px-2.5 py-1 rounded-lg text-xs font-bold ${
                env?.dockerInstalled
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
              }`}
            >
              {env?.dockerInstalled ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              <span>{env?.dockerInstalled ? 'AVAILABLE' : 'INACTIVE / NATIVE READY'}</span>
            </span>
          </div>

          <div className="p-3 bg-[#121622] rounded-xl border border-[#263045] font-mono text-xs text-slate-300">
            <div className="text-[11px] text-slate-500 mb-1 font-sans">Status & Recommendation:</div>
            <div>
              {env?.dockerInstalled
                ? env.dockerVersion
                : 'Native runner is active! Binary k6 and Locust execute directly on host without container latency.'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

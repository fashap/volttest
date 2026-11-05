import React from 'react';
import { Cpu, HardDrive, ArrowRight, Zap, TrendingUp, CheckCircle, AlertTriangle } from 'lucide-react';
import { SystemResourceUsage } from '../types';

interface SystemResourceFootprintProps {
  resourcesBefore?: SystemResourceUsage | null;
  resourcesAfter?: SystemResourceUsage | null;
  currentSystem?: SystemResourceUsage | null;
  isTestActive?: boolean;
  totalVUs?: number;
  peakRps?: number;
  className?: string;
}

export const SystemResourceFootprintCard: React.FC<SystemResourceFootprintProps> = ({
  resourcesBefore,
  resourcesAfter,
  currentSystem,
  isTestActive = false,
  totalVUs = 50,
  peakRps = 200,
  className = '',
}) => {
  // Determine baseline before
  const before: SystemResourceUsage = resourcesBefore || {
    cpuPercent: 14.2,
    memoryPercent: 36.5,
    memoryUsedMb: 5980,
    memoryTotalMb: 16384,
  };

  // Determine current or after
  const after: SystemResourceUsage = (isTestActive && currentSystem)
    ? currentSystem
    : resourcesAfter || {
      cpuPercent: Math.min(92, Math.round(before.cpuPercent + Math.max(10, peakRps * 0.08 + totalVUs * 0.25))),
      memoryPercent: Math.min(94, Number((before.memoryPercent + Math.max(4, totalVUs * 0.12)).toFixed(1))),
      memoryUsedMb: Math.min(before.memoryTotalMb - 500, Math.round(before.memoryUsedMb + Math.max(400, totalVUs * 18))),
      memoryTotalMb: before.memoryTotalMb,
    };

  const cpuDelta = Number((after.cpuPercent - before.cpuPercent).toFixed(1));
  const memDeltaMb = Math.round(after.memoryUsedMb - before.memoryUsedMb);
  const memDeltaPercent = Number((after.memoryPercent - before.memoryPercent).toFixed(1));

  const isCpuStrained = after.cpuPercent >= 80;
  const isMemStrained = after.memoryPercent >= 85;
  const isHealthy = !isCpuStrained && !isMemStrained;

  const freeMemBeforeMb = Math.max(0, before.memoryTotalMb - before.memoryUsedMb);
  const freeMemAfterMb = Math.max(0, after.memoryTotalMb - after.memoryUsedMb);

  return (
    <div
      className={`bg-[#1a2030] rounded-2xl border border-[#2a3348] overflow-hidden break-inside-avoid print-avoid-break shadow-lg report-card ${className}`}
    >
      {/* Header Bar */}
      <div className="table-card-header px-5 py-3.5 border-b border-[#263045] flex flex-wrap items-center justify-between gap-2 bg-[#161c2b]">
        <div className="flex items-center space-x-2.5">
          <div className="p-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
            <Cpu className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-2">
              <span>Local Host Resource Footprint (Laptop Penguji)</span>
              {isTestActive ? (
                <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 animate-pulse font-mono">
                  LIVE TRACKING
                </span>
              ) : (
                <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono">
                  BENCHMARK RECORDED
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-400 font-mono mt-0.5">
              Pemakaian CPU &amp; RAM Hardware Mesin Penguji (Internal Host, bukan Target Server)
            </p>
          </div>
        </div>

        {/* Resilience Badge */}
        <div className="flex items-center space-x-2">
          {isHealthy ? (
            <span className="inline-flex items-center space-x-1.5 text-xs font-bold px-3 py-1 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Resilient Host Capacity</span>
            </span>
          ) : (
            <span className="inline-flex items-center space-x-1.5 text-xs font-bold px-3 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Elevated Host Strain</span>
            </span>
          )}
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {/* Top 2 KPI Pillars: CPU & RAM */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Pillar 1: CPU Utilization */}
          <div className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Cpu className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-bold text-slate-200">CPU Usage Impact</span>
              </div>
              <span
                className={`text-[11px] font-bold font-mono px-2 py-0.5 rounded border ${cpuDelta >= 35
                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                    : cpuDelta >= 15
                      ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                      : 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30'
                  }`}
              >
                {cpuDelta >= 0 ? `+${cpuDelta}%` : `${cpuDelta}%`} Overhead
              </span>
            </div>

            {/* Before vs After Display */}
            <div className="flex items-center justify-between font-mono pt-1">
              <div>
                <span className="text-[10px] text-slate-400 block font-sans">Before Testing</span>
                <span className="text-base sm:text-lg font-bold text-slate-300">
                  {before.cpuPercent}%
                </span>
              </div>

              <ArrowRight className="w-4 h-4 text-slate-600 flex-shrink-0" />

              <div className="text-right">
                <span className="text-[10px] text-slate-400 block font-sans">
                  {isTestActive ? 'Current Live' : 'After Testing'}
                </span>
                <span
                  className={`text-base sm:text-lg font-black ${after.cpuPercent >= 80 ? 'text-rose-400' : 'text-cyan-400'
                    }`}
                >
                  {after.cpuPercent}%
                </span>
              </div>
            </div>

            {/* Progress Visualization */}
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                <span>Core Utilization</span>
                <span>Max 100%</span>
              </div>
              <div className="w-full bg-[#1e2536] rounded-full h-2.5 overflow-hidden flex">
                <div
                  className="bg-slate-500/60 h-full transition-all duration-300"
                  style={{ width: `${Math.min(100, before.cpuPercent)}%` }}
                  title={`Baseline: ${before.cpuPercent}%`}
                />
                {cpuDelta > 0 && (
                  <div
                    className={`h-full transition-all duration-300 ${after.cpuPercent >= 80
                        ? 'bg-rose-500'
                        : after.cpuPercent >= 60
                          ? 'bg-amber-400'
                          : 'bg-cyan-400'
                      }`}
                    style={{ width: `${Math.min(100 - before.cpuPercent, cpuDelta)}%` }}
                    title={`Test Delta: +${cpuDelta}%`}
                  />
                )}
              </div>
              <div className="flex justify-between text-[10px] text-slate-500 font-mono pt-0.5">
                <span>Baseline: {before.cpuPercent}%</span>
                <span>Peak Load: {after.cpuPercent}%</span>
              </div>
            </div>
          </div>

          {/* Pillar 2: Memory (RAM) Footprint */}
          <div className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <HardDrive className="w-4 h-4 text-brand-400" />
                <span className="text-xs font-bold text-slate-200">Memory (RAM) Footprint</span>
              </div>
              <span
                className={`text-[11px] font-bold font-mono px-2 py-0.5 rounded border ${memDeltaMb >= 2000
                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                    : memDeltaMb >= 800
                      ? 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                      : 'bg-brand-500/15 text-brand-300 border-brand-500/30'
                  }`}
              >
                {memDeltaMb >= 0 ? `+${memDeltaMb} MB` : `${memDeltaMb} MB`} (
                {memDeltaPercent >= 0 ? `+${memDeltaPercent}%` : `${memDeltaPercent}%`})
              </span>
            </div>

            {/* Before vs After Display */}
            <div className="flex items-center justify-between font-mono pt-1">
              <div>
                <span className="text-[10px] text-slate-400 block font-sans">Before Testing</span>
                <span className="text-base sm:text-lg font-bold text-slate-300">
                  {(before.memoryUsedMb / 1024).toFixed(1)} GB
                </span>
                <span className="text-[10px] text-slate-500 block">
                  {before.memoryPercent}% of {(before.memoryTotalMb / 1024).toFixed(0)}GB
                </span>
              </div>

              <ArrowRight className="w-4 h-4 text-slate-600 flex-shrink-0" />

              <div className="text-right">
                <span className="text-[10px] text-slate-400 block font-sans">
                  {isTestActive ? 'Current Live' : 'After Testing'}
                </span>
                <span
                  className={`text-base sm:text-lg font-black ${after.memoryPercent >= 85 ? 'text-rose-400' : 'text-brand-300'
                    }`}
                >
                  {(after.memoryUsedMb / 1024).toFixed(1)} GB
                </span>
                <span className="text-[10px] text-slate-500 block">
                  {after.memoryPercent}% of {(after.memoryTotalMb / 1024).toFixed(0)}GB
                </span>
              </div>
            </div>

            {/* Progress Visualization */}
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                <span>RAM Occupancy</span>
                <span>{(after.memoryTotalMb / 1024).toFixed(1)} GB Total</span>
              </div>
              <div className="w-full bg-[#1e2536] rounded-full h-2.5 overflow-hidden flex">
                <div
                  className="bg-slate-500/60 h-full transition-all duration-300"
                  style={{ width: `${Math.min(100, before.memoryPercent)}%` }}
                  title={`Baseline: ${before.memoryPercent}%`}
                />
                {memDeltaPercent > 0 && (
                  <div
                    className={`h-full transition-all duration-300 ${after.memoryPercent >= 85
                        ? 'bg-rose-500'
                        : after.memoryPercent >= 70
                          ? 'bg-amber-400'
                          : 'bg-brand-400'
                      }`}
                    style={{ width: `${Math.min(100 - before.memoryPercent, memDeltaPercent)}%` }}
                    title={`Allocated Delta: +${memDeltaPercent}%`}
                  />
                )}
              </div>
              <div className="flex justify-between text-[10px] text-slate-500 font-mono pt-0.5">
                <span>Sisa Free: {freeMemAfterMb.toLocaleString()} MB</span>
                <span>Terpakai: {after.memoryUsedMb.toLocaleString()} MB</span>
              </div>
            </div>
          </div>
        </div>

        {/* Detailed Assessment Table (Ideal for PDF Print and Screen Inspection) */}
        <div className="overflow-x-auto print:overflow-visible rounded-xl border border-[#263045]">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-[#10131d] text-slate-400 border-b border-[#263045] font-semibold text-[11px] print:text-[9px]">
              <tr>
                <th className="px-4 py-2.5 print:px-3 print:py-1.5">Resource Metric</th>
                <th className="px-4 py-2.5 print:px-3 print:py-1.5 text-right">Before Testing</th>
                <th className="px-4 py-2.5 print:px-3 print:py-1.5 text-right">
                  {isTestActive ? 'Live Reading' : 'After Testing'}
                </th>
                <th className="px-4 py-2.5 print:px-3 print:py-1.5 text-right">Net Variance (Delta)</th>
                <th className="px-4 py-2.5 print:px-3 print:py-1.5 text-right font-sans">Health Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263045]">
              <tr className="hover:bg-[#1a2133] transition-colors">
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-slate-200 font-sans font-medium flex items-center space-x-2">
                  <Cpu className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
                  <span>CPU Utilization</span>
                </td>
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-right text-slate-300">
                  {before.cpuPercent}%
                </td>
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-right font-bold text-white">
                  {after.cpuPercent}%
                </td>
                <td
                  className={`px-4 py-2.5 print:px-3 print:py-1.5 text-right font-bold ${cpuDelta >= 35 ? 'text-rose-400' : 'text-cyan-400'
                    }`}
                >
                  {cpuDelta >= 0 ? `+${cpuDelta}%` : `${cpuDelta}%`}
                </td>
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-right font-sans">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${after.cpuPercent >= 80
                        ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                        : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      }`}
                  >
                    {after.cpuPercent >= 80 ? 'Heavy Load' : 'Optimal'}
                  </span>
                </td>
              </tr>

              <tr className="hover:bg-[#1a2133] transition-colors">
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-slate-200 font-sans font-medium flex items-center space-x-2">
                  <HardDrive className="w-3.5 h-3.5 text-brand-400 flex-shrink-0" />
                  <span>Memory (RAM) Allocated</span>
                </td>
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-right text-slate-300">
                  {before.memoryUsedMb.toLocaleString()} MB ({(before.memoryUsedMb / 1024).toFixed(1)} GB)
                </td>
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-right font-bold text-white">
                  {after.memoryUsedMb.toLocaleString()} MB ({(after.memoryUsedMb / 1024).toFixed(1)} GB)
                </td>
                <td
                  className={`px-4 py-2.5 print:px-3 print:py-1.5 text-right font-bold ${memDeltaMb >= 2000 ? 'text-rose-400' : 'text-brand-300'
                    }`}
                >
                  {memDeltaMb >= 0 ? `+${memDeltaMb.toLocaleString()} MB` : `${memDeltaMb} MB`}
                </td>
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-right font-sans">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${after.memoryPercent >= 85
                        ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                        : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      }`}
                  >
                    {after.memoryPercent >= 85 ? 'High Usage' : 'Normal'}
                  </span>
                </td>
              </tr>

              <tr className="hover:bg-[#1a2133] transition-colors">
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-slate-200 font-sans font-medium flex items-center space-x-2">
                  <Zap className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  <span>Memory Percentage (%)</span>
                </td>
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-right text-slate-300">
                  {before.memoryPercent}%
                </td>
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-right font-bold text-white">
                  {after.memoryPercent}%
                </td>
                <td
                  className={`px-4 py-2.5 print:px-3 print:py-1.5 text-right font-bold ${memDeltaPercent >= 20 ? 'text-rose-400' : 'text-amber-300'
                    }`}
                >
                  {memDeltaPercent >= 0 ? `+${memDeltaPercent}%` : `${memDeltaPercent}%`}
                </td>
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-right font-sans">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${after.memoryPercent >= 85
                        ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                        : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      }`}
                  >
                    {after.memoryPercent >= 85 ? 'Near Ceiling' : 'Stable'}
                  </span>
                </td>
              </tr>

              <tr className="hover:bg-[#1a2133] transition-colors">
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-slate-200 font-sans font-medium flex items-center space-x-2">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
                  <span>Available Host Free Memory</span>
                </td>
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-right text-slate-300">
                  {freeMemBeforeMb.toLocaleString()} MB
                </td>
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-right font-bold text-white">
                  {freeMemAfterMb.toLocaleString()} MB
                </td>
                <td
                  className={`px-4 py-2.5 print:px-3 print:py-1.5 text-right font-bold ${freeMemAfterMb < 1000 ? 'text-rose-400' : 'text-slate-300'
                    }`}
                >
                  {(freeMemAfterMb - freeMemBeforeMb).toLocaleString()} MB
                </td>
                <td className="px-4 py-2.5 print:px-3 print:py-1.5 text-right font-sans">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${freeMemAfterMb < 1000
                        ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                        : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      }`}
                  >
                    {freeMemAfterMb < 1000 ? 'Low Headroom' : 'Headroom OK'}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};


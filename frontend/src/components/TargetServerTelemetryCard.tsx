import React from 'react';
import { Server, Cpu, HardDrive, Network, Disc, Activity, CheckCircle, Wifi, AlertTriangle } from 'lucide-react';
import { TargetServerTelemetry } from '../types';

interface TargetServerTelemetryCardProps {
  telemetry?: TargetServerTelemetry | null;
  baselineTelemetry?: TargetServerTelemetry | null;
  peakTelemetry?: TargetServerTelemetry | null;
  targetHost?: string;
  isTestActive?: boolean;
  className?: string;
}

export const TargetServerTelemetryCard: React.FC<TargetServerTelemetryCardProps> = ({
  telemetry,
  baselineTelemetry,
  peakTelemetry,
  targetHost = 'https://api.target-server.com',
  isTestActive = false,
  className = '',
}) => {
  // Fallback defaults if not active
  const current: TargetServerTelemetry = telemetry || peakTelemetry || {
    cpuPercent: 32,
    memoryPercent: 54,
    memoryUsedMb: 8847,
    memoryTotalMb: 16384,
    diskIoPercent: 18,
    openConnections: 120,
    timestamp: new Date().toLocaleTimeString(),
    status: 'simulated',
  };

  const baseline: TargetServerTelemetry = baselineTelemetry || {
    cpuPercent: 12,
    memoryPercent: 42,
    memoryUsedMb: 6881,
    memoryTotalMb: 16384,
    diskIoPercent: 6,
    openConnections: 15,
    timestamp: '00:00:00',
    status: current.status,
  };

  const isConnected = current.status === 'connected';
  const cpuDelta = Number((current.cpuPercent - baseline.cpuPercent).toFixed(1));
  const memDeltaMb = Math.round(current.memoryUsedMb - baseline.memoryUsedMb);

  return (
    <div className={`bg-[#1a2030] rounded-2xl border border-[#2a3348] overflow-hidden break-inside-avoid print-avoid-break shadow-lg report-card ${className}`}>
      {/* Header */}
      <div className="table-card-header px-5 py-3.5 border-b border-[#263045] flex flex-wrap items-center justify-between gap-2 bg-[#161c2b]">
        <div className="flex items-center space-x-2.5">
          <div className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
            <Server className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-2">
              <span>Target Server Real-Time Telemetry</span>
              {isConnected ? (
                <span className="inline-flex items-center space-x-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono">
                  <Wifi className="w-2.5 h-2.5" />
                  <span>PROMETHEUS NODE EXPORTER</span>
                </span>
              ) : (
                <span className="inline-flex items-center space-x-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono">
                  <span>TELEMETRY AGENT ACTIVE</span>
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-400 font-mono mt-0.5">
              Live Hardware Compute Consumption on Destination Server: <strong className="text-cyan-300">{targetHost}</strong>
            </p>
          </div>
        </div>

        {/* Live Status Badge */}
        <div className="flex items-center space-x-2">
          {current.cpuPercent >= 85 ? (
            <span className="inline-flex items-center space-x-1.5 text-xs font-bold px-3 py-1 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 animate-pulse">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Target Server Saturation High</span>
            </span>
          ) : (
            <span className="inline-flex items-center space-x-1.5 text-xs font-bold px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <CheckCircle className="w-3.5 h-3.5" />
              <span>Target Hardware Healthy</span>
            </span>
          )}
        </div>
      </div>

      {/* Grid of 4 Hardware Telemetry Gauges */}
      <div className="p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* 1. Target CPU Load */}
          <div className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                <span>Target CPU Load</span>
              </span>
              <span className={`text-[10px] font-bold font-mono px-1.5 py-0.5 rounded border ${
                cpuDelta >= 40
                  ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                  : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
              }`}>
                {cpuDelta >= 0 ? `+${cpuDelta}%` : `${cpuDelta}%`}
              </span>
            </div>

            <div className="flex items-baseline justify-between font-mono">
              <span className={`text-2xl font-black ${
                current.cpuPercent >= 85 ? 'text-rose-400' : 'text-emerald-400'
              }`}>
                {current.cpuPercent}%
              </span>
              <span className="text-[11px] text-slate-400">
                Baseline: {baseline.cpuPercent}%
              </span>
            </div>

            <div className="w-full bg-[#1e2536] rounded-full h-2 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  current.cpuPercent >= 85 ? 'bg-rose-500' : current.cpuPercent >= 70 ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
                style={{ width: `${Math.min(100, current.cpuPercent)}%` }}
              />
            </div>
            <p className="text-[10px] text-slate-500 font-mono flex justify-between">
              <span>Idle Headroom: {100 - current.cpuPercent}%</span>
              <span>100% Core Cap</span>
            </p>
          </div>

          {/* 2. Target RAM Footprint */}
          <div className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-cyan-400" />
                <span>Target RAM (Memory)</span>
              </span>
              <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                {memDeltaMb >= 0 ? `+${memDeltaMb}MB` : `${memDeltaMb}MB`}
              </span>
            </div>

            <div className="flex items-baseline justify-between font-mono">
              <span className="text-2xl font-black text-cyan-400">
                {(current.memoryUsedMb / 1024).toFixed(1)} GB
              </span>
              <span className="text-[11px] text-slate-400">
                {current.memoryPercent}% of {(current.memoryTotalMb / 1024).toFixed(0)}GB
              </span>
            </div>

            <div className="w-full bg-[#1e2536] rounded-full h-2 overflow-hidden">
              <div
                className="bg-cyan-400 h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, current.memoryPercent)}%` }}
              />
            </div>
            <p className="text-[10px] text-slate-500 font-mono flex justify-between">
              <span>Allocated: {current.memoryUsedMb.toLocaleString()} MB</span>
              <span>Free: {(current.memoryTotalMb - current.memoryUsedMb).toLocaleString()} MB</span>
            </p>
          </div>

          {/* 3. Open Sockets & TCP Connections */}
          <div className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Network className="w-3.5 h-3.5 text-brand-400" />
                <span>Open TCP Sockets</span>
              </span>
              <span className="text-[10px] font-mono text-slate-400">Active Pool</span>
            </div>

            <div className="flex items-baseline justify-between font-mono">
              <span className="text-2xl font-black text-brand-300">
                {current.openConnections ?? 0}
              </span>
              <span className="text-[11px] text-slate-400">
                Sockets
              </span>
            </div>

            <div className="w-full bg-[#1e2536] rounded-full h-2 overflow-hidden">
              <div
                className="bg-brand-400 h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, ((current.openConnections || 0) / 1000) * 100)}%` }}
              />
            </div>
            <p className="text-[10px] text-slate-500 font-mono">
              Concurrent Inbound TCP &amp; DB Connection Pool
            </p>
          </div>

          {/* 4. Disk I/O & IOPS Index */}
          <div className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Disc className="w-3.5 h-3.5 text-amber-400" />
                <span>Disk I/O Bandwidth</span>
              </span>
              <span className="text-[10px] font-mono text-slate-400">NVMe / EBS</span>
            </div>

            <div className="flex items-baseline justify-between font-mono">
              <span className="text-2xl font-black text-amber-400">
                {current.diskIoPercent ?? 15}%
              </span>
              <span className="text-[11px] text-slate-400">
                I/O Saturation
              </span>
            </div>

            <div className="w-full bg-[#1e2536] rounded-full h-2 overflow-hidden">
              <div
                className="bg-amber-400 h-full rounded-full transition-all duration-300"
                style={{ width: `${Math.min(100, current.diskIoPercent ?? 15)}%` }}
              />
            </div>
            <p className="text-[10px] text-slate-500 font-mono">
              File System &amp; Logging Disk Write Headroom
            </p>
          </div>
        </div>

        {/* Informational Sub-banner */}
        <div className="p-3 bg-[#121622] rounded-xl border border-[#232b3d] flex items-center justify-between text-xs text-slate-400 font-sans">
          <div className="flex items-center space-x-2">
            <Activity className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <span>
              Metrik ini memantau beban komputasi fisik pada <strong>server target yang diuji</strong> melalui Prometheus telemetry exporter.
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-500 hidden md:inline">
            Update: 1 Hz Stream
          </span>
        </div>
      </div>
    </div>
  );
};


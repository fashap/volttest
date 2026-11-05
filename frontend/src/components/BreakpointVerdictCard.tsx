import React from 'react';
import { Target, AlertTriangle, CheckCircle, TrendingUp, Zap, Clock, ShieldCheck, Flame } from 'lucide-react';
import { BreakpointVerdict, BreakpointConfig } from '../types';

interface BreakpointVerdictCardProps {
  verdict?: BreakpointVerdict | null;
  breakpointConfig?: BreakpointConfig;
  currentVUs?: number;
  currentRps?: number;
  elapsedSec?: number;
  isTestActive?: boolean;
  className?: string;
}

export const BreakpointVerdictCard: React.FC<BreakpointVerdictCardProps> = ({
  verdict,
  breakpointConfig = { startVUs: 20, stepVUs: 25, stepIntervalSec: 15, maxVUs: 500 },
  currentVUs = 20,
  currentRps = 80,
  elapsedSec = 0,
  isTestActive = false,
  className = '',
}) => {
  const stepInterval = breakpointConfig.stepIntervalSec || 15;
  const currentStepNum = Math.floor(elapsedSec / stepInterval) + 1;
  const secInCurrentStep = elapsedSec % stepInterval;
  const secRemainingInStep = Math.max(0, stepInterval - secInCurrentStep);

  const isDegraded = verdict?.breakpointFound;

  return (
    <div
      className={`rounded-2xl border overflow-hidden break-inside-avoid print-avoid-break shadow-xl report-card ${
        isDegraded
          ? 'bg-[#1e1724] border-rose-500/40'
          : 'bg-[#151c2d] border-brand-500/40'
      } ${className}`}
    >
      {/* Header Bar */}
      <div className="px-5 py-3.5 border-b border-[#2a354c] flex flex-wrap items-center justify-between gap-2 bg-[#121826]">
        <div className="flex items-center space-x-2.5">
          <div
            className={`p-1.5 rounded-lg border ${
              isDegraded
                ? 'bg-rose-500/20 text-rose-400 border-rose-500/40'
                : 'bg-brand-500/20 text-brand-300 border-brand-500/40'
            }`}
          >
            <Target className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white tracking-tight flex items-center gap-2">
              <span>Automated Capacity &amp; Breakpoint Profiler</span>
              {isTestActive ? (
                <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse font-mono">
                  STEP-RAMP ACTIVE
                </span>
              ) : isDegraded ? (
                <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 font-mono">
                  BREAKPOINT FOUND
                </span>
              ) : (
                <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono">
                  MAX CAPACITY SATISFIED
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-400 font-mono mt-0.5">
              Auto-Limit Sizing: Identifikasi batas aman beban konkurensi sebelum terjadi degradasi
            </p>
          </div>
        </div>

        {/* Status Pill */}
        <div>
          {isTestActive ? (
            <div className="flex items-center space-x-2 text-xs font-mono bg-[#182133] px-3 py-1 rounded-xl border border-[#2b3a56]">
              <span className="text-slate-400">Step {currentStepNum}:</span>
              <span className="text-cyan-400 font-bold">{currentVUs} VUs</span>
              <span className="text-slate-600">•</span>
              <span className="text-amber-400 font-bold">+{breakpointConfig.stepVUs} VUs in {secRemainingInStep}s</span>
            </div>
          ) : isDegraded ? (
            <span className="inline-flex items-center space-x-1.5 text-xs font-bold px-3 py-1 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Titik Jenuh Terdeteksi</span>
            </span>
          ) : (
            <span className="inline-flex items-center space-x-1.5 text-xs font-bold px-3 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Kapasitas Lolos Maksimal</span>
            </span>
          )}
        </div>
      </div>

      {/* Main Sizing Verdict */}
      <div className="p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Safe Capacity VUs */}
          <div className="bg-[#101420] p-4 rounded-xl border border-[#263148] space-y-1">
            <span className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Batas Aman Konkurensi (Safe VUs)</span>
            </span>
            <div className="flex items-baseline space-x-2 font-mono">
              <span className="text-3xl font-black text-emerald-400">
                {verdict ? verdict.maxSafeVUs : currentVUs}
              </span>
              <span className="text-xs text-slate-400 font-sans">Virtual Users</span>
            </div>
            <p className="text-[11px] text-slate-500 font-sans">
              Beban maksimal di mana sistem tetap beroperasi tanpa error dan latensi SLA terpenuhi.
            </p>
          </div>

          {/* Safe Peak RPS */}
          <div className="bg-[#101420] p-4 rounded-xl border border-[#263148] space-y-1">
            <span className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-cyan-400" />
              <span>Throughput Maksimal (Safe RPS)</span>
            </span>
            <div className="flex items-baseline space-x-2 font-mono">
              <span className="text-3xl font-black text-cyan-400">
                {verdict ? verdict.maxSafeRps : currentRps}
              </span>
              <span className="text-xs text-slate-400 font-sans">Requests / sec</span>
            </div>
            <p className="text-[11px] text-slate-500 font-sans">
              Laju pemrosesan request tertinggi sebelum server mengalami antrean backlog.
            </p>
          </div>

          {/* Degradation Trigger Point */}
          <div className="bg-[#101420] p-4 rounded-xl border border-[#263148] space-y-1">
            <span className="text-xs text-slate-400 font-medium flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              <span>Titik Awal Degradasi (Trip Point)</span>
            </span>
            <div className="flex items-baseline space-x-2 font-mono">
              <span className={`text-3xl font-black ${isDegraded ? 'text-rose-400' : 'text-slate-400'}`}>
                {verdict?.failureStepVUs ? `${verdict.failureStepVUs} VUs` : isTestActive ? `Testing...` : `Tidak Terjadi`}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-sans">
              Ambang batas di mana lonjakan error atau latensi p95 mulai melanggar toleransi.
            </p>
          </div>
        </div>

        {/* Detailed Reason & SRE Sizing Recommendation */}
        {verdict && (
          <div
            className={`p-4 rounded-xl border text-xs font-mono space-y-2 ${
              isDegraded
                ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            }`}
          >
            <div className="flex items-center space-x-2 font-bold font-sans">
              {isDegraded ? <Flame className="w-4 h-4 text-rose-400" /> : <CheckCircle className="w-4 h-4 text-emerald-400" />}
              <span>Executive Sizing Summary:</span>
            </div>
            <p className="font-sans leading-relaxed text-slate-200">
              {verdict.reason}
            </p>
            <div className="pt-2 border-t border-white/10 text-[11px] text-slate-400 font-sans">
              <strong>Rekomendasi Kapasitas Produksi:</strong> Pasang Horizontal Pod Autoscaler (HPA) atau tambahkan node worker jika proyeksi traffic mendatang diprediksi melampaui <strong>{verdict.maxSafeVUs} VUs</strong>.
            </div>
          </div>
        )}
      </div>
    </div>
  );
};


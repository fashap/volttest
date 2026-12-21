import React from 'react';
import {
  Sparkles,
  Zap,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
  Lightbulb,
  CheckCircle2,
  Clock,
  Activity,
  Layers,
  ArrowUpRight,
} from 'lucide-react';
import { MetricSnapshot } from '../types';

interface PerformanceDiagnosticCardProps {
  metrics: MetricSnapshot[];
  totalRequests: number;
  totalFailures: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  maxLatencyMs: number;
  peakRps: number;
  slaPassed: boolean;
  slaViolations: string[];
  cumulativeBreakdown: Record<string, number>;
  status?: string;
}

export const PerformanceDiagnosticCard: React.FC<PerformanceDiagnosticCardProps> = ({
  metrics,
  totalRequests,
  totalFailures,
  avgLatencyMs,
  p95LatencyMs,
  p99LatencyMs,
  maxLatencyMs,
  peakRps,
  slaPassed,
  slaViolations,
  cumulativeBreakdown,
  status,
}) => {
  // If not enough data, don't show
  if (totalRequests === 0 && metrics.length === 0) return null;

  const errorRatePct = totalRequests > 0 ? (totalFailures / totalRequests) * 100 : 0;

  // 1. Calculate Performance Health Score (0 - 100)
  let score = 100;
  // Error penalty
  score -= Math.min(45, errorRatePct * 6);
  // Latency penalty
  if (avgLatencyMs > 1500) score -= 25;
  else if (avgLatencyMs > 800) score -= 15;
  else if (avgLatencyMs > 400) score -= 8;

  // Tail latency penalty
  const tailRatio = avgLatencyMs > 0 ? p99LatencyMs / avgLatencyMs : 1;
  if (tailRatio > 3.5) score -= 12;
  else if (tailRatio > 2.5) score -= 6;

  // SLA penalty
  if (!slaPassed) {
    score -= Math.max(15, slaViolations.length * 8);
  }

  score = Math.max(15, Math.min(100, Math.round(score)));

  let grade = 'A';
  let gradeColor = 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30';
  let gradeText = 'RESILIENT';
  if (score < 60) {
    grade = 'D';
    gradeColor = 'text-rose-400 bg-rose-500/15 border-rose-500/30';
    gradeText = 'BOTTLENECKED';
  } else if (score < 75) {
    grade = 'C';
    gradeColor = 'text-amber-400 bg-amber-500/15 border-amber-500/30';
    gradeText = 'DEGRADING';
  } else if (score < 90) {
    grade = 'B';
    gradeColor = 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30';
    gradeText = 'STABLE';
  }

  // 2. Throughput Saturation & Knee-point Analysis
  let throughputInsight = {
    title: 'Throughput Scaling Sehat',
    desc: `Throughput puncak mencapai ${peakRps.toLocaleString()} RPS dengan skalabilitas beban yang stabil.`,
    isWarning: false,
  };

  if (metrics.length >= 6) {
    // Find point of max RPS and see if VUs continued increasing while RPS dropped
    let maxRpsSnapshot = metrics[0];
    let maxRpsIndex = 0;
    metrics.forEach((m, idx) => {
      if (m.rps > maxRpsSnapshot.rps) {
        maxRpsSnapshot = m;
        maxRpsIndex = idx;
      }
    });

    const lastSlice = metrics.slice(-3);
    const avgEndVUs = lastSlice.reduce((acc, m) => acc + m.vus, 0) / lastSlice.length;
    const avgEndRps = lastSlice.reduce((acc, m) => acc + m.rps, 0) / lastSlice.length;

    if (avgEndVUs > maxRpsSnapshot.vus * 1.3 && avgEndRps < maxRpsSnapshot.rps * 0.85) {
      throughputInsight = {
        title: `Saturasi Throughput Terdeteksi pada ~${maxRpsSnapshot.vus} VUs`,
        desc: `RPS mencapai titik jenuh (${maxRpsSnapshot.rps} req/s). Penambahan virtual user di atas titik ini menurunkan throughput efektif dan memperpanjang antrian request.`,
        isWarning: true,
      };
    }
  }

  // 3. Tail Latency & Jitter Analysis
  let tailInsight = {
    title: 'Distribusi Latency Konsisten',
    desc: `Rasio tail latency p99 (${p99LatencyMs}ms) terhadap rata-rata (${avgLatencyMs}ms) adalah ${tailRatio.toFixed(1)}x (normal & terprediksi).`,
    isWarning: false,
  };

  if (tailRatio > 3.0) {
    tailInsight = {
      title: 'High Tail Latency Spike (Jitter Tinggi)',
      desc: `Latency p99 (${p99LatencyMs}ms) melonjak ${tailRatio.toFixed(1)}x dibanding rata-rata (${avgLatencyMs}ms). Mengindikasikan potensi contention lock database, garbage collection pause, atau resource starvation.`,
      isWarning: true,
    };
  }

  // 4. Root Cause of Errors
  let errorInsight = {
    title: 'Zero Error Rate (100% Sukses)',
    desc: 'Target server melayani seluruh lalu lintas tanpa kegagalan HTTP 4xx/5xx.',
    isCritical: false,
  };

  if (totalFailures > 0) {
    const errorCodes = Object.keys(cumulativeBreakdown);
    const has504 = cumulativeBreakdown['504'] > 0;
    const has502 = cumulativeBreakdown['502'] > 0;
    const has500 = cumulativeBreakdown['500'] > 0;
    const has429 = cumulativeBreakdown['429'] > 0;

    if (has504 || has502) {
      errorInsight = {
        title: 'Bottleneck: Upstream Timeout (HTTP 502/504)',
        desc: `Ditemukan kegagalan gateway timeout. Reverse proxy/load balancer gagal mendapatkan respon dari backend service sebelum connection timeout.`,
        isCritical: true,
      };
    } else if (has500) {
      errorInsight = {
        title: 'Bottleneck: Internal Server Error (HTTP 500)',
        desc: `Server target mengalami crash atau unhandled exception pada kondisi concurrency tinggi. Periksa log backend target.`,
        isCritical: true,
      };
    } else if (has429) {
      errorInsight = {
        title: 'Throttling: Rate Limiter Aktif (HTTP 429)',
        desc: `Permintaan ditolak oleh rate limiting middleware / API gateway target server karena melebihi kuota per detik.`,
        isCritical: true,
      };
    } else {
      errorInsight = {
        title: `Error Burst HTTP (${errorCodes.join(', ')})`,
        desc: `${totalFailures.toLocaleString()} request gagal (${errorRatePct.toFixed(2)}% error rate). Target server mengalami kegagalan respons.`,
        isCritical: true,
      };
    }
  }

  // 5. Actionable Recommendations
  const recommendations: string[] = [];
  if (totalFailures > 0) {
    if (cumulativeBreakdown['504'] || cumulativeBreakdown['502']) {
      recommendations.push(
        'Tingkatkan upstream timeout dan perbesar thread pool / worker pool pada service backend dan reverse proxy (Nginx / Envoy).',
      );
      recommendations.push(
        'Perbesar database connection pool (misal: HikariCP / pgpool) untuk menghindari blocking pada query berdurasi panjang.',
      );
    }
    if (cumulativeBreakdown['500']) {
      recommendations.push(
        'Audit memory heap dan CPU throttling pada server target. Pastikan exception handling tidak menjatuhkan worker process.',
      );
    }
    if (cumulativeBreakdown['429']) {
      recommendations.push(
        'Sesuaikan konfigurasi rate limiter atau tambahkan IP allowlist pada API Gateway untuk pengujian load testing.',
      );
    }
  }

  if (tailRatio > 3.0) {
    recommendations.push(
      'Analisis slow query log dan tambahkan database index pada tabel yang diakses oleh endpoint latency tinggi.',
    );
  }

  if (throughputInsight.isWarning) {
    recommendations.push(
      `Skalakan horizontal (tambah pod/instance) untuk melayani beban di atas ${throughputInsight.title.match(/\d+/)?.[0] || '100'} VUs.`,
    );
  }

  if (recommendations.length === 0) {
    recommendations.push('Sistem menunjukkan ketahanan performa prima. Pertahankan konfigurasi saat ini.');
    recommendations.push('Lakukan uji Spike Test berkala untuk memvalidasi elastisitas auto-scaler server.');
  }

  return (
    <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] overflow-hidden space-y-0 break-inside-avoid print-avoid-break shadow-lg report-card">
      {/* Header */}
      <div className="table-card-header p-4 sm:p-5 border-b border-[#263045] bg-[#161c2b] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
                AI &amp; Heuristic Performance Diagnostics
              </h2>
              <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-brand-500/20 text-brand-300 border border-brand-500/30 whitespace-nowrap shrink-0">
                PRO INSIGHTS
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Analisis otomatis throughput bottleneck, tail latency degradation, dan identifikasi akar masalah (root cause).
            </p>
          </div>
        </div>

        {/* Health Score Pill */}
        <div className="flex items-center space-x-3 bg-[#121622] px-3.5 py-2 rounded-xl border border-[#263045] self-start sm:self-auto shrink-0">
          <div className="text-right whitespace-nowrap">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
              Health Score
            </span>
            <span className="text-xs text-slate-300 font-mono">
              {score}/100 Point
            </span>
          </div>
          <div className={`px-2.5 py-1 rounded-lg text-xs font-black font-mono border whitespace-nowrap ${gradeColor}`}>
            GRADE {grade} • {gradeText}
          </div>
        </div>
      </div>

      {/* Diagnostic Findings Grid */}
      <div className="diagnostic-grid p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 print:grid-cols-1 gap-3.5 bg-[#141723]">
        {/* Card 1: Throughput Saturation */}
        <div
          className={`p-3.5 rounded-xl border transition-all ${
            throughputInsight.isWarning
              ? 'bg-amber-500/10 border-amber-500/30'
              : 'bg-[#1a2030] border-[#263045]'
          }`}
        >
          <div className="flex items-center space-x-2 mb-1.5">
            {throughputInsight.isWarning ? (
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <h3
              className={`text-xs font-bold leading-snug ${
                throughputInsight.isWarning ? 'text-amber-300' : 'text-slate-200'
              }`}
            >
              {throughputInsight.title}
            </h3>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed font-sans">
            {throughputInsight.desc}
          </p>
        </div>

        {/* Card 2: Tail Latency */}
        <div
          className={`p-3.5 rounded-xl border transition-all ${
            tailInsight.isWarning
              ? 'bg-amber-500/10 border-amber-500/30'
              : 'bg-[#1a2030] border-[#263045]'
          }`}
        >
          <div className="flex items-center space-x-2 mb-1.5">
            {tailInsight.isWarning ? (
              <Clock className="w-4 h-4 text-amber-400 shrink-0" />
            ) : (
              <Activity className="w-4 h-4 text-cyan-400 shrink-0" />
            )}
            <h3
              className={`text-xs font-bold leading-snug ${
                tailInsight.isWarning ? 'text-amber-300' : 'text-slate-200'
              }`}
            >
              {tailInsight.title}
            </h3>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed font-sans">
            {tailInsight.desc}
          </p>
        </div>

        {/* Card 3: Error & Root Cause */}
        <div
          className={`p-3.5 rounded-xl border transition-all ${
            errorInsight.isCritical
              ? 'bg-rose-500/10 border-rose-500/30'
              : 'bg-[#1a2030] border-[#263045]'
          }`}
        >
          <div className="flex items-center space-x-2 mb-1.5">
            {errorInsight.isCritical ? (
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <h3
              className={`text-xs font-bold leading-snug ${
                errorInsight.isCritical ? 'text-rose-300' : 'text-slate-200'
              }`}
            >
              {errorInsight.title}
            </h3>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed font-sans">
            {errorInsight.desc}
          </p>
        </div>
      </div>

      {/* Actionable Engineering Recommendations */}
      <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-t border-[#263045] bg-[#121622] space-y-2">
        <div className="flex items-center space-x-1.5 text-xs font-bold text-slate-300">
          <Lightbulb className="w-4 h-4 text-amber-400" />
          <span>Rekomendasi Rekayasa Performa (Actionable Recommendations):</span>
        </div>
        <ul className="space-y-1.5">
          {recommendations.map((rec, rIdx) => (
            <li
              key={rIdx}
              className="flex items-start space-x-2 text-[11px] text-slate-300 font-sans"
            >
              <span className="text-brand-400 font-bold shrink-0 mt-0.5">•</span>
              <span>{rec}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
};


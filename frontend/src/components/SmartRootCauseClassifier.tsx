import React from 'react';
import {
  Database,
  Server,
  Layers,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Cpu,
  Zap,
  TrendingDown,
  ShieldCheck,
  ShieldAlert,
} from 'lucide-react';
import { TestExecution, MetricSnapshot, TestScenario } from '../types';

interface SmartRootCauseClassifierProps {
  execution: TestExecution | null;
  metrics: MetricSnapshot[];
  scenario?: TestScenario | null;
}

export const SmartRootCauseClassifier: React.FC<SmartRootCauseClassifierProps> = ({
  execution,
  metrics,
  scenario,
}) => {
  if (!execution) return null;

  // Aggregate metrics (fallback to non-zero metric snapshots during live runs)
  const nonZeroMetricSnaps = metrics.filter(
    (m) => m.rps > 0 && ((m.latency?.p95 || 0) > 0 || (m.latency?.avg || 0) > 0),
  );
  const totalRequests =
    execution.totalRequests ||
    metrics.reduce((acc, m) => acc + (m.rps || 0), 0) ||
    0;
  const totalFailures = metrics.reduce((acc, m) => acc + (m.errors?.total || 0), 0);
  const errorRate = totalRequests > 0 ? Number(((totalFailures / totalRequests) * 100).toFixed(2)) : 0;
  const avgLatency =
    execution.avgLatencyMs ||
    (nonZeroMetricSnaps.length > 0
      ? Math.round(
          nonZeroMetricSnaps.reduce((acc, m) => acc + (m.latency?.avg || 0), 0) /
            nonZeroMetricSnaps.length,
        )
      : 0);
  const p95Latency =
    execution.p95LatencyMs ||
    (nonZeroMetricSnaps.length > 0
      ? Math.round(
          nonZeroMetricSnaps.reduce((acc, m) => acc + (m.latency?.p95 || 0), 0) /
            nonZeroMetricSnaps.length,
        )
      : 0);

  // Error breakdown aggregation
  const errorBreakdown: Record<string, number> = {};
  metrics.forEach((m) => {
    if (m.errors?.breakdown) {
      Object.entries(m.errors.breakdown).forEach(([k, v]) => {
        errorBreakdown[k] = (errorBreakdown[k] || 0) + v;
      });
    }
  });

  const count504 = errorBreakdown['504'] || errorBreakdown['Gateway Timeout'] || 0;
  const count502 = errorBreakdown['502'] || errorBreakdown['Bad Gateway'] || 0;
  const count500 = errorBreakdown['500'] || errorBreakdown['Internal Server Error'] || 0;
  const count429 = errorBreakdown['429'] || errorBreakdown['Too Many Requests'] || 0;

  // Tail Spread calculation
  const tailRatio = avgLatency > 0 ? (p95Latency - avgLatency) / avgLatency : 0;

  // Pillar 1: Database & Query Layer
  let dbStatus: 'optimal' | 'warning' | 'critical' = 'optimal';
  let dbTitle = 'Optimal Query Execution';
  let dbDiagnostics = 'Distribusi latensi p95 merata tanpa lonjakan tail spread yang signifikan (< 40%). Database memproses transaksi dengan cepat.';
  let dbRecommendations = [
    'Indeks database dan ukuran connection pool saat ini berada dalam toleransi performa aman.',
    'Pertahankan pemantauan berkala saat ada penambahan volume data di tabel utama.',
  ];

  if (tailRatio > 1.6 || p95Latency > 2000 || count504 > 0) {
    dbStatus = 'critical';
    dbTitle = 'Kueri Database Berat & Antrean Pool Tercekik';
    dbDiagnostics = `Latensi p95 (${p95Latency} ms) terpaut sangat jauh dari rata-rata (${avgLatency} ms) dengan rasio tail spread ${(tailRatio * 100).toFixed(0)}%. Pola ini khas kueri berat yang melakukan Sequential Scan tanpa index, connection pool database habis, atau lock contention pada transaksi serentak.`;
    dbRecommendations = [
      'Jalankan "EXPLAIN ANALYZE" pada query SQL utama untuk mendeteksi missing composite index pada kolom filter WHERE dan JOIN.',
      'Tingkatkan batas connection pool pada backend / PgBouncer / HikariCP agar thread request tidak antre menunggu koneksi DB.',
      'Terapkan cache layer (Redis / Memcached) untuk endpoint katalog atau master data yang dominan dibaca.',
      'Hindari lock tabel panjang; pisahkan operasi write berat ke background job / message queue.',
    ];
  } else if (tailRatio > 0.8 || p95Latency > 750) {
    dbStatus = 'warning';
    dbTitle = 'Variasi Latensi Kueri Moderat';
    dbDiagnostics = `Variasi latensi meningkat saat konkurensi VUs bertambah (p95: ${p95Latency} ms). Terlihat indikasi bottleneck mikro pada pembacaan database.`;
    dbRecommendations = [
      'Audit potensi N+1 queries pada ORM (Prisma / TypeORM / Eloquent / Hibernate).',
      'Manfaatkan database read replica untuk membagi beban kueri analitik/laporan dari kueri transaksional.',
    ];
  }

  // Pillar 2: Server & Infrastructure Layer
  let serverStatus: 'optimal' | 'warning' | 'critical' = 'optimal';
  let serverTitle = 'Infrastruktur Stabil & Berdaya Tahan Tinggi';
  let serverDiagnostics = 'Backend server berhasil melayani konkurensi VUs tanpa drop koneksi atau error HTTP 5xx/429 (0% kegagalan).';
  let serverRecommendations = [
    'Kapasitas CPU, memori, dan worker process backend memadai untuk beban uji ini.',
    'Konfigurasi keep-alive HTTP reuse berjalan optimal.',
  ];

  if (errorRate > 4 || count500 > 0 || count502 > 0 || count429 > 0) {
    serverStatus = 'critical';
    serverTitle = 'Saturasi Resource Server & Gangguan Gateway';
    serverDiagnostics = `Ditemukan ${totalFailures.toLocaleString()} kegagalan (${errorRate}% error rate). Kode status HTTP 500/502/429 mengindikasikan server backend kehabisan memori (OOM), CPU throttling, atau reverse proxy Nginx memutus koneksi upstream karena timeout.`;
    serverRecommendations = [
      'Periksa log sistem/Kubernetes untuk melihat apakah pod terbunuh akibat OOMKilled (Out of Memory).',
      'Naikkan resource limits (CPU/RAM) pada instance server atau aktifkan Horizontal Pod Autoscaler (HPA).',
      'Sesuaikan konfigurasi Nginx reverse proxy: tingkatkan worker_connections dan naikkan proxy_read_timeout.',
      'Jika muncul HTTP 429, naikkan rate-limit threshold pada WAF/API Gateway untuk skenario lonjakan trafik legitimate.',
    ];
  } else if (errorRate > 0.5 || totalFailures > 0) {
    serverStatus = 'warning';
    serverTitle = 'Gejala Beban Server Mendekati Ambang Batas';
    serverDiagnostics = `Terdapat ${totalFailures} request yang gagal (${errorRate}%). Server mulai mengalami fluktuasi saat menerima beban puncak.`;
    serverRecommendations = [
      'Pantau event loop lag (khusus Node.js) atau thread utilization (Python/Go).',
      'Gunakan connection pooling HTTP agent untuk mencegah socket exhaustion (TIME_WAIT).',
    ];
  }

  // Pillar 3: Frontend & Payload Layer
  let feStatus: 'optimal' | 'warning' | 'critical' = 'optimal';
  let feTitle = 'Payload Responsif & Efisiensi Jaringan';
  let feDiagnostics = 'Ukuran respon API terpantau efisien sehingga tidak membebani alokasi bandwidth klien maupun server.';
  let feRecommendations = [
    'Ukuran payload JSON memenuhi kaidah efisiensi data transfer modern.',
    'Tetap terapkan kompresi gzip/brotli untuk meminimalkan latensi jaringan mobile.',
  ];

  const totalThroughputKb = metrics.reduce((acc, m) => acc + (m.throughput_kb || 0), 0);
  const avgPayloadKb = totalRequests > 0 ? totalThroughputKb / totalRequests : 0;

  if (avgPayloadKb > 400) {
    feStatus = 'critical';
    feTitle = 'Overfetching Payload & Respon Terlalu Besar';
    feDiagnostics = `Rata-rata ukuran respon tercatat sangat besar (~${avgPayloadKb.toFixed(1)} KB per request). Transfer data masif ini memperlambat waktu parsing di browser/mobile dan boros bandwidth server.`;
    feRecommendations = [
      'Terapkan pagination ketat (limit 20-50 item per halaman) agar query tidak me-return ribuan row sekaligus.',
      'Gunakan JSON field pruning / projection agar endpoint hanya mengirim field yang benar-benar digunakan tampilan antarmuka.',
      'Wajib aktifkan kompresi Brotli / Gzip pada layer Web Server (Nginx / Caddy / Cloudflare).',
    ];
  } else if (avgPayloadKb > 150) {
    feStatus = 'warning';
    feTitle = 'Payload Ukuran Menengah';
    feDiagnostics = `Rata-rata payload ~${avgPayloadKb.toFixed(1)} KB. Respon data dapat dioptimasi lebih lanjut untuk pengalaman pengguna mobile yang lebih gesit.`;
    feRecommendations = [
      'Evaluasi pemotongan properti objek JSON yang berulang atau kosong (null/undefined).',
      'Pasang header Cache-Control (ETag / max-age) pada data statis agar klien tidak perlu mengunduh ulang.',
    ];
  }

  // Overall Health Score Calculation
  let healthScore = 100;
  healthScore -= Math.min(45, errorRate * 5);
  healthScore -= Math.min(30, tailRatio * 25);
  if (!execution.slaPassed) healthScore -= 15;
  healthScore = Math.max(12, Math.min(100, Math.round(healthScore)));

  const getScoreBadge = (score: number) => {
    if (score >= 90) return { grade: 'A+', label: 'EXCELLENT RESILIENCE', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' };
    if (score >= 80) return { grade: 'A', label: 'STRONG CAPABILITY', color: 'text-cyan-400 bg-cyan-500/10 border-cyan-500/30' };
    if (score >= 65) return { grade: 'B', label: 'ACCEPTABLE UNDER LOAD', color: 'text-amber-400 bg-amber-500/10 border-amber-500/30' };
    if (score >= 45) return { grade: 'C', label: 'DEGRADED PERFORMANCE', color: 'text-orange-400 bg-orange-500/10 border-orange-500/30' };
    return { grade: 'F', label: 'CRITICAL BOTTLENECK', color: 'text-rose-400 bg-rose-500/10 border-rose-500/30' };
  };

  const badge = getScoreBadge(healthScore);

  const getStatusIcon = (status: 'optimal' | 'warning' | 'critical') => {
    switch (status) {
      case 'optimal':
        return <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />;
      case 'warning':
        return <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />;
      case 'critical':
        return <XCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />;
    }
  };

  const getStatusBorder = (status: 'optimal' | 'warning' | 'critical') => {
    switch (status) {
      case 'optimal':
        return 'border-emerald-500/30 bg-emerald-950/10';
      case 'warning':
        return 'border-amber-500/30 bg-amber-950/10';
      case 'critical':
        return 'border-rose-500/40 bg-rose-950/20';
    }
  };

  return (
    <div className="bg-[#181d2a] rounded-2xl border border-[#2a3348] p-5 sm:p-6 mb-8 shadow-xl report-card">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[#263045] gap-3">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="text-base sm:text-lg font-bold text-white">
                Smart Root Cause Classifier
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 print:hidden">
                AI TRIAGE MATRIX
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Diagnostik otomatis lintas 3 pilar arsitektur: Database / Query, Server / Infra, dan Frontend / Payload.
            </p>
          </div>
        </div>

        {/* Health Score Pill */}
        <div className="flex items-center space-x-3 self-start sm:self-auto">
          <div className="text-right">
            <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Resilience Score</div>
            <div className="text-xs text-slate-300 font-medium">Berdasarkan rasio p95, error & SLA</div>
          </div>
          <div className={`flex items-center space-x-2 px-3 py-1.5 rounded-xl border font-bold text-sm ${badge.color}`}>
            <span className="text-lg font-black">{healthScore}</span>
            <span className="text-xs">({badge.grade})</span>
          </div>
        </div>
      </div>

      {/* 3 Pillars Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 mt-5 print:grid-cols-1 print:gap-4">
        {/* Pillar 1: Database & Query Layer */}
        <div className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${getStatusBorder(dbStatus)} pillar-card`}>
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#263045]/60">
              <div className="flex items-center space-x-2">
                <Database className="w-4 h-4 text-cyan-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  1. Database & Query Layer
                </span>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                dbStatus === 'optimal' ? 'bg-emerald-500/20 text-emerald-400' :
                dbStatus === 'warning' ? 'bg-amber-500/20 text-amber-400' :
                'bg-rose-500/20 text-rose-400'
              }`}>
                {dbStatus}
              </span>
            </div>

            <div className="mt-3">
              <div className="flex items-start space-x-2">
                {getStatusIcon(dbStatus)}
                <h4 className="text-xs sm:text-sm font-semibold text-slate-100 leading-snug">
                  {dbTitle}
                </h4>
              </div>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                {dbDiagnostics}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#263045]/60">
            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1.5 flex items-center space-x-1">
              <span>Rekomendasi Rekayasa:</span>
            </div>
            <ul className="space-y-1 text-[11px] text-slate-300">
              {dbRecommendations.map((rec, i) => (
                <li key={i} className="flex items-start space-x-1.5">
                  <span className="text-cyan-400">•</span>
                  <span dangerouslySetInnerHTML={{ __html: rec }} />
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Pillar 2: Server & Infrastructure Layer */}
        <div className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${getStatusBorder(serverStatus)} pillar-card`}>
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#263045]/60">
              <div className="flex items-center space-x-2">
                <Server className="w-4 h-4 text-purple-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  2. Server & Infra Layer
                </span>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                serverStatus === 'optimal' ? 'bg-emerald-500/20 text-emerald-400' :
                serverStatus === 'warning' ? 'bg-amber-500/20 text-amber-400' :
                'bg-rose-500/20 text-rose-400'
              }`}>
                {serverStatus}
              </span>
            </div>

            <div className="mt-3">
              <div className="flex items-start space-x-2">
                {getStatusIcon(serverStatus)}
                <h4 className="text-xs sm:text-sm font-semibold text-slate-100 leading-snug">
                  {serverTitle}
                </h4>
              </div>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                {serverDiagnostics}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#263045]/60">
            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1.5 flex items-center space-x-1">
              <span>Rekomendasi Rekayasa:</span>
            </div>
            <ul className="space-y-1 text-[11px] text-slate-300">
              {serverRecommendations.map((rec, i) => (
                <li key={i} className="flex items-start space-x-1.5">
                  <span className="text-purple-400">•</span>
                  <span dangerouslySetInnerHTML={{ __html: rec }} />
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Pillar 3: Frontend & Payload Layer */}
        <div className={`p-4 rounded-xl border flex flex-col justify-between transition-all ${getStatusBorder(feStatus)} pillar-card`}>
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#263045]/60">
              <div className="flex items-center space-x-2">
                <Layers className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  3. Frontend & Payload Layer
                </span>
              </div>
              <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                feStatus === 'optimal' ? 'bg-emerald-500/20 text-emerald-400' :
                feStatus === 'warning' ? 'bg-amber-500/20 text-amber-400' :
                'bg-rose-500/20 text-rose-400'
              }`}>
                {feStatus}
              </span>
            </div>

            <div className="mt-3">
              <div className="flex items-start space-x-2">
                {getStatusIcon(feStatus)}
                <h4 className="text-xs sm:text-sm font-semibold text-slate-100 leading-snug">
                  {feTitle}
                </h4>
              </div>
              <p className="text-[11px] text-slate-400 mt-2 leading-relaxed">
                {feDiagnostics}
              </p>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#263045]/60">
            <div className="text-[10px] uppercase font-bold text-slate-400 mb-1.5 flex items-center space-x-1">
              <span>Rekomendasi Rekayasa:</span>
            </div>
            <ul className="space-y-1 text-[11px] text-slate-300">
              {feRecommendations.map((rec, i) => (
                <li key={i} className="flex items-start space-x-1.5">
                  <span className="text-emerald-400">•</span>
                  <span dangerouslySetInnerHTML={{ __html: rec }} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

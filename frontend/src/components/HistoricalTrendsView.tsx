import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import {
  TrendingUp,
  TrendingDown,
  Calendar,
  ShieldCheck,
  ShieldAlert,
  Activity,
  AlertTriangle,
  Zap,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { TestExecution } from '../types';

interface HistoricalTrendsViewProps {
  history: TestExecution[];
}

export const HistoricalTrendsView: React.FC<HistoricalTrendsViewProps> = ({ history }) => {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);

  // Sort chronological (oldest to newest)
  const sortedHistory = [...history].sort((a, b) => {
    const tA = a.startedAt ? new Date(a.startedAt).getTime() : 0;
    const tB = b.startedAt ? new Date(b.startedAt).getTime() : 0;
    return tA - tB;
  });

  // Calculate high-level stats
  const totalRuns = history.length;
  const passedRuns = history.filter((h) => h.slaPassed).length;
  const passRate = totalRuns > 0 ? Math.round((passedRuns / totalRuns) * 100) : 100;
  const avgOverallLatency =
    totalRuns > 0
      ? Math.round(history.reduce((acc, h) => acc + (h.avgLatencyMs || 0), 0) / totalRuns)
      : 0;
  const maxOverallRps = totalRuns > 0 ? Math.max(...history.map((h) => h.peakRps || 0)) : 0;

  // Detect regression in last runs
  let regressionAlert: { isDegrading: boolean; message: string } = {
    isDegrading: false,
    message: 'Performa stabil: Tren latensi rata-rata konsisten tanpa lonjakan regresi.',
  };

  if (sortedHistory.length >= 3) {
    const last3 = sortedHistory.slice(-3);
    const avgRecent = last3.reduce((acc, h) => acc + (h.avgLatencyMs || 0), 0) / 3;
    const firstRuns = sortedHistory.slice(0, Math.max(1, sortedHistory.length - 3));
    const avgBaseline = firstRuns.reduce((acc, h) => acc + (h.avgLatencyMs || 0), 0) / firstRuns.length;

    if (avgRecent > avgBaseline * 1.25) {
      regressionAlert = {
        isDegrading: true,
        message: `Terdeteksi regresi performa: Latensi rata-rata 3 sesi terakhir (${Math.round(avgRecent)}ms) naik >25% dibanding baseline historis (${Math.round(avgBaseline)}ms).`,
      };
    }
  }

  // Group by scenario for reliability matrix
  const scenarioMap = new Map<string, { total: number; passed: number; avgLat: number; maxRps: number }>();
  history.forEach((h) => {
    const baseName = h.scenarioName.replace(/\s*-\s*\d{4}-\d{2}-\d{2}.*$/, '').trim() || h.scenarioName;
    const current = scenarioMap.get(baseName) || { total: 0, passed: 0, avgLat: 0, maxRps: 0 };
    current.total += 1;
    if (h.slaPassed) current.passed += 1;
    current.avgLat += h.avgLatencyMs || 0;
    current.maxRps = Math.max(current.maxRps, h.peakRps || 0);
    scenarioMap.set(baseName, current);
  });

  // Initialize and update ECharts
  useEffect(() => {
    if (!chartRef.current || sortedHistory.length === 0) return;

    if (!chartInstance.current) {
      chartInstance.current = echarts.init(chartRef.current);
    }

    const categories = sortedHistory.map((item, idx) => {
      if (item.startedAt) {
        try {
          const d = new Date(item.startedAt);
          return `${d.getDate()}/${d.getMonth() + 1} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
        } catch {}
      }
      const match = item.scenarioName.match(/\b\d{4}-\d{2}-\d{2}\s+(\d{2}:\d{2})\b/);
      if (match) return match[1];
      return `Run #${idx + 1}`;
    });

    const avgLatencies = sortedHistory.map((h) => h.avgLatencyMs || 0);
    const p95Latencies = sortedHistory.map((h) => h.p95LatencyMs || 0);
    const peakRps = sortedHistory.map((h) => h.peakRps || 0);

    const option: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#181d2a',
        borderColor: '#2e384e',
        textStyle: { color: '#f8fafc', fontSize: 11 },
      },
      grid: {
        top: 35,
        left: 45,
        right: 45,
        bottom: 25,
      },
      xAxis: {
        type: 'category',
        data: categories,
        axisLine: { lineStyle: { color: '#334155' } },
        axisLabel: { color: '#94a3b8', fontSize: 10 },
      },
      yAxis: [
        {
          type: 'value',
          name: 'Latency (ms)',
          nameTextStyle: { color: '#94a3b8', fontSize: 10 },
          splitLine: { lineStyle: { color: '#1e293b' } },
          axisLabel: { color: '#94a3b8', fontSize: 10 },
        },
        {
          type: 'value',
          name: 'Peak RPS',
          nameTextStyle: { color: '#10b981', fontSize: 10 },
          position: 'right',
          splitLine: { show: false },
          axisLabel: { color: '#10b981', fontSize: 10 },
        },
      ],
      series: [
        {
          name: 'Peak RPS',
          type: 'bar',
          yAxisIndex: 1,
          data: peakRps,
          itemStyle: { color: '#10b981', opacity: 0.35, borderRadius: [4, 4, 0, 0] },
        },
        {
          name: 'Avg Latency (ms)',
          type: 'line',
          yAxisIndex: 0,
          data: avgLatencies,
          smooth: true,
          lineStyle: { width: 3, color: '#06b6d4' },
          itemStyle: { color: '#06b6d4' },
          symbolSize: 6,
        },
        {
          name: 'p95 Latency (ms)',
          type: 'line',
          yAxisIndex: 0,
          data: p95Latencies,
          smooth: true,
          lineStyle: { width: 2, type: 'dashed', color: '#f59e0b' },
          itemStyle: { color: '#f59e0b' },
          symbolSize: 5,
        },
      ],
    };

    chartInstance.current.setOption(option);

    const handleResize = () => chartInstance.current?.resize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, [sortedHistory]);

  if (history.length === 0) {
    return (
      <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] p-10 text-center text-slate-400 text-xs sm:text-sm">
        Belum ada riwayat pengujian untuk memetakan tren historis. Jalankan pengujian pertama Anda!
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-1">
          <span className="text-xs text-slate-400 font-medium">Total Eksekusi Pengujian</span>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold font-mono text-white">{totalRuns}</span>
            <span className="text-xs text-slate-500 font-sans">sesi terekam</span>
          </div>
        </div>

        <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-1">
          <span className="text-xs text-slate-400 font-medium">SLA Pass Rate Keseluruhan</span>
          <div className="flex items-baseline space-x-2">
            <span
              className={`text-2xl font-bold font-mono ${
                passRate >= 90 ? 'text-emerald-400' : passRate >= 75 ? 'text-amber-400' : 'text-rose-400'
              }`}
            >
              {passRate}%
            </span>
            <span className="text-xs text-slate-500 font-sans">
              ({passedRuns}/{totalRuns} passed)
            </span>
          </div>
        </div>

        <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-1">
          <span className="text-xs text-slate-400 font-medium">Rata-Rata Latensi Historis</span>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold font-mono text-cyan-400">{avgOverallLatency}</span>
            <span className="text-xs text-cyan-300/70 font-sans">ms</span>
          </div>
        </div>

        <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-1">
          <span className="text-xs text-slate-400 font-medium">Peak RPS Tertinggi</span>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold font-mono text-indigo-400">{maxOverallRps}</span>
            <span className="text-xs text-indigo-300/70 font-sans">req/sec</span>
          </div>
        </div>
      </div>

      {/* Regression Alert Banner */}
      <div
        className={`p-4 rounded-2xl border flex items-center space-x-3 text-xs ${
          regressionAlert.isDegrading
            ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
        }`}
      >
        {regressionAlert.isDegrading ? (
          <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
        ) : (
          <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
        )}
        <span className="font-semibold">{regressionAlert.message}</span>
      </div>

      {/* Performance Trend Chart (Apache ECharts) */}
      <div className="bg-[#1a2030] p-5 sm:p-6 rounded-2xl border border-[#2a3348] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#263045] pb-3">
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight flex items-center space-x-2">
              <Activity className="w-4 h-4 text-cyan-400" />
              <span>Evolusi Tren Latensi &amp; Throughput Lintas Sesi</span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Grafik runut waktu (chronological) performa dari sesi pengujian pertama hingga sesi terbaru
            </p>
          </div>
          <div className="flex items-center space-x-3 text-[11px] font-mono">
            <span className="flex items-center gap-1.5 text-cyan-400">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400"></span> Avg Latency (ms)
            </span>
            <span className="flex items-center gap-1.5 text-amber-400">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400"></span> p95 Latency (ms)
            </span>
            <span className="flex items-center gap-1.5 text-emerald-400">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span> Peak RPS
            </span>
          </div>
        </div>

        <div ref={chartRef} className="h-72 w-full" />
      </div>

      {/* SLA Calendar Heatmap & Reliability Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Heatmap Matrix */}
        <div className="lg:col-span-6 bg-[#1a2030] p-5 rounded-2xl border border-[#2a3348] space-y-3.5">
          <div className="flex items-center justify-between border-b border-[#263045] pb-3">
            <h4 className="text-xs font-bold text-white flex items-center space-x-2">
              <Calendar className="w-4 h-4 text-brand-400" />
              <span>SLA Compliance Run Map</span>
            </h4>
            <span className="text-[11px] font-mono text-slate-400">
              {passedRuns} Lulus / {totalRuns - passedRuns} Gagal
            </span>
          </div>

          <p className="text-xs text-slate-400">
            Representasi visual status keberhasilan pemenuhan SLA pada setiap pengujian:
          </p>

          <div className="grid grid-cols-6 sm:grid-cols-8 gap-2 pt-1">
            {sortedHistory.map((h, hIdx) => {
              const isPass = h.slaPassed;
              return (
                <div
                  key={h.id}
                  title={`${h.scenarioName} • ${h.avgLatencyMs}ms • ${isPass ? 'SLA Passed' : 'SLA Failed'}`}
                  className={`p-2 rounded-xl border flex flex-col items-center justify-center space-y-1 transition-all hover:scale-105 cursor-pointer ${
                    isPass
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-400'
                      : 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                  }`}
                >
                  <span className="text-[10px] font-mono font-bold">#{hIdx + 1}</span>
                  {isPass ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                  <span className="text-[9px] font-mono">{h.avgLatencyMs}ms</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Scenario Grouping Table */}
        <div className="lg:col-span-6 bg-[#1a2030] p-5 rounded-2xl border border-[#2a3348] space-y-3.5">
          <div className="flex items-center justify-between border-b border-[#263045] pb-3">
            <h4 className="text-xs font-bold text-white flex items-center space-x-2">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              <span>Reliability Matrix per Skenario</span>
            </h4>
            <span className="text-[11px] font-mono text-slate-400">
              {scenarioMap.size} tipe skenario
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-[#121622] text-slate-400 border-b border-[#263045] text-[11px]">
                <tr>
                  <th className="px-3 py-2 font-sans">Nama Skenario</th>
                  <th className="px-3 py-2 text-right">Runs</th>
                  <th className="px-3 py-2 text-right">Pass Rate</th>
                  <th className="px-3 py-2 text-right">Avg Latency</th>
                  <th className="px-3 py-2 text-right">Peak RPS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263045]">
                {Array.from(scenarioMap.entries()).map(([scName, data], idx) => {
                  const scPassRate = Math.round((data.passed / data.total) * 100);
                  const scAvgLat = Math.round(data.avgLat / data.total);

                  return (
                    <tr key={idx} className="hover:bg-[#1f2638]">
                      <td className="px-3 py-2.5 font-sans font-medium text-slate-200 truncate max-w-xs">
                        {scName}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-300">{data.total}</td>
                      <td className="px-3 py-2.5 text-right">
                        <span
                          className={`font-bold ${
                            scPassRate >= 90
                              ? 'text-emerald-400'
                              : scPassRate >= 60
                              ? 'text-amber-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {scPassRate}%
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right text-cyan-400 font-bold">
                        {scAvgLat}ms
                      </td>
                      <td className="px-3 py-2.5 text-right text-indigo-400 font-bold">
                        {data.maxRps}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};

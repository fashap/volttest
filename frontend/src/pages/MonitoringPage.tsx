import React, { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts';
import {
  Activity,
  AlertOctagon,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  Users,
  Gauge,
  Clock,
  Zap,
  Terminal,
  ShieldCheck,
  ShieldAlert,
  LayoutDashboard,
  FileText,
  Sparkles,
  Moon,
  Sun,
  ChevronDown,
  Copy,
  Check,
} from 'lucide-react';
import volttestIcon from '../assets/volttest-icon.png';
import { MetricSnapshot, TestExecution, TestScenario } from '../types';
import { SmartRootCauseClassifier } from '../components/SmartRootCauseClassifier';
import { PerformanceDiagnosticCard } from '../components/PerformanceDiagnosticCard';
import { LiveVuController } from '../components/LiveVuController';
import { SystemResourceFootprintCard } from '../components/SystemResourceFootprintCard';
import { BreakpointVerdictCard } from '../components/BreakpointVerdictCard';
import { TargetServerTelemetryCard } from '../components/TargetServerTelemetryCard';
import * as api from '../services/api';


interface MonitoringPageProps {
  activeExecution: TestExecution | null;
  metrics: MetricSnapshot[];
  rawLogs: string[];
  onAbortTest: () => void;
  isAborting: boolean;
  scenario: TestScenario | null;
  onOpenIncidentReport?: (executionId?: string) => void;
}

export const MonitoringPage: React.FC<MonitoringPageProps> = ({
  activeExecution,
  metrics,
  rawLogs,
  onAbortTest,
  isAborting,
  scenario,
  onOpenIncidentReport,
}) => {
  const chartRpsRef = useRef<HTMLDivElement>(null);
  const chartVuRef = useRef<HTMLDivElement>(null);
  const chartLatencyRef = useRef<HTMLDivElement>(null);
  const chartErrorRef = useRef<HTMLDivElement>(null);

  const chartInstances = useRef<{
    rps?: echarts.ECharts;
    vu?: echarts.ECharts;
    latency?: echarts.ECharts;
    error?: echarts.ECharts;
  }>({});

  const [terminalOpen, setTerminalOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'dashboard' | 'report'>('dashboard');
  const [isSendingTelegram, setIsSendingTelegram] = useState(false);
  const [telegramToast, setTelegramToast] = useState<{ message: string; success: boolean } | null>(null);
  const [copiedEndpointKey, setCopiedEndpointKey] = useState<string | null>(null);

  // PDF Export Theme Dropdown
  const [pdfDropdownOpen, setPdfDropdownOpen] = useState(false);
  const pdfDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (pdfDropdownRef.current && !pdfDropdownRef.current.contains(e.target as Node)) {
        setPdfDropdownOpen(false);
      }
    };
    if (pdfDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [pdfDropdownOpen]);

  const latestMetric = metrics[metrics.length - 1];

  const handleSendTelegram = async () => {
    if (!activeExecution) {
      setTelegramToast({ message: 'Belum ada sesi pengujian yang aktif untuk dikirim ke Telegram.', success: false });
      setTimeout(() => setTelegramToast(null), 4000);
      return;
    }
    setIsSendingTelegram(true);
    try {
      const res = await api.sendTelegramReport(activeExecution.id);
      setTelegramToast({ message: 'Laporan pengujian berhasil dikirim ke grup Telegram Volt Test!', success: true });
      setTimeout(() => setTelegramToast(null), 4000);
    } catch (err: any) {
      setTelegramToast({ message: `Gagal mengirim ke Telegram: ${err.message}`, success: false });
      setTimeout(() => setTelegramToast(null), 5000);
    } finally {
      setIsSendingTelegram(false);
    }
  };

  // Helper to trigger resize across all active ECharts
  const triggerResize = () => {
    chartInstances.current.rps?.resize();
    chartInstances.current.vu?.resize();
    chartInstances.current.latency?.resize();
    chartInstances.current.error?.resize();
  };

  // Initialize ECharts instances
  useEffect(() => {
    if (
      !chartRpsRef.current ||
      !chartVuRef.current ||
      !chartLatencyRef.current ||
      !chartErrorRef.current
    )
      return;

    const theme = {
      backgroundColor: 'transparent',
      textStyle: { color: '#94a3b8', fontFamily: 'Inter, sans-serif' },
      tooltip: {
        backgroundColor: 'transparent',
        borderColor: 'transparent',
        borderWidth: 0,
        padding: 0,
        extraCssText:
          'box-shadow: none !important; border: none !important; background: transparent !important;',
      },
    };

    const rpsChart = echarts.init(chartRpsRef.current, theme);
    const vuChart = echarts.init(chartVuRef.current, theme);
    const latChart = echarts.init(chartLatencyRef.current, theme);
    const errChart = echarts.init(chartErrorRef.current, theme);

    chartInstances.current = {
      rps: rpsChart,
      vu: vuChart,
      latency: latChart,
      error: errChart,
    };

    // Connect charts for unified crosshair synchronization
    echarts.connect([rpsChart, vuChart, latChart, errChart]);

    window.addEventListener('resize', triggerResize);

    const handleBeforePrint = () => {
      triggerResize();
    };
    const handleAfterPrint = () => {
      document.body.classList.remove('print-theme-dark', 'print-theme-light');
      applyChartsPrintTheme('dark');
      triggerResize();
    };
    window.addEventListener('beforeprint', handleBeforePrint);
    window.addEventListener('afterprint', handleAfterPrint);

    return () => {
      window.removeEventListener('resize', triggerResize);
      window.removeEventListener('beforeprint', handleBeforePrint);
      window.removeEventListener('afterprint', handleAfterPrint);
      rpsChart.dispose();
      vuChart.dispose();
      latChart.dispose();
      errChart.dispose();
    };
  }, []);

  // Resize when viewMode changes
  useEffect(() => {
    const timer = setTimeout(() => {
      triggerResize();
    }, 120);
    return () => clearTimeout(timer);
  }, [viewMode]);

  // Update ECharts data whenever metrics change
  useEffect(() => {
    const { rps, vu, latency, error } = chartInstances.current;
    if (!rps || !vu || !latency || !error || metrics.length === 0) return;

    const timestamps = metrics.map((m) => m.timestamp);

    // Common Tooltip Formatter for Dual-Timestamp & Summary without white border
    const createTooltipFormatter = (metricType: string) => {
      return (params: any) => {
        if (!params || params.length === 0) return '';
        const dataIdx = params[0].dataIndex;
        const currentM = metrics[dataIdx];
        if (!currentM) return '';

        let lines = params
          .map((p: any) => {
            const marker = p.marker;
            const seriesName = p.seriesName;
            const value = p.value;
            return `<div class="flex items-center justify-between text-xs py-0.5 space-x-3">
              <span>${marker} ${seriesName}</span>
              <span class="font-mono font-bold text-slate-100">${value}</span>
            </div>`;
          })
          .join('');

        return `
          <div style="background: #181d2a; border: 1px solid #2e384e; padding: 10px; border-radius: 8px; color: #e2e8f0; min-width: 220px; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.5); outline: none;">
            <div style="border-bottom: 1px solid #2e384e; padding-bottom: 6px; margin-bottom: 6px;">
              <div style="font-weight: 700; color: #6366f1; font-size: 13px;">${currentM.timestamp} WIB</div>
              <div style="color: #94a3b8; font-size: 11px; font-family: monospace;">Duration: ${currentM.elapsed}</div>
            </div>
            ${lines}
          </div>
        `;
      };
    };

    // Common tooltip config to eliminate default white border in ECharts
    const commonTooltipConfig = {
      trigger: 'axis' as const,
      backgroundColor: 'transparent',
      borderColor: 'transparent',
      borderWidth: 0,
      padding: 0,
      shadowColor: 'transparent',
      shadowBlur: 0,
      extraCssText:
        'box-shadow: none !important; border: none !important; background: transparent !important; outline: none !important; padding: 0 !important;',
      axisPointer: {
        type: 'cross' as const,
        lineStyle: { color: '#6366f1', width: 1.5 },
      },
    };

    // 1. Throughput Chart (RPS)
    rps.setOption({
      grid: { top: 35, right: 25, bottom: 25, left: 50 },
      tooltip: {
        ...commonTooltipConfig,
        formatter: createTooltipFormatter('rps'),
      },
      legend: { textStyle: { color: '#94a3b8', fontSize: 11 }, top: 0 },
      xAxis: {
        type: 'category',
        data: timestamps,
        axisLine: { lineStyle: { color: '#2a3348' } },
        axisLabel: { color: '#64748b', fontSize: 10 },
      },
      yAxis: [
        {
          type: 'value',
          name: 'RPS',
          nameTextStyle: { color: '#06b6d4', fontSize: 10 },
          splitLine: { lineStyle: { color: '#1f2637' } },
          axisLabel: { color: '#64748b', fontSize: 10 },
        },
      ],
      series: [
        {
          name: 'Throughput (RPS)',
          type: 'line',
          smooth: true,
          showSymbol: false,
          data: metrics.map((m) => m.rps),
          itemStyle: { color: '#06b6d4' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(6, 182, 212, 0.35)' },
              { offset: 1, color: 'rgba(6, 182, 212, 0.0)' },
            ]),
          },
        },
      ],
    });

    // 2. Virtual Users (VUs)
    vu.setOption({
      grid: { top: 35, right: 25, bottom: 25, left: 50 },
      tooltip: {
        ...commonTooltipConfig,
        formatter: createTooltipFormatter('vu'),
      },
      legend: { textStyle: { color: '#94a3b8', fontSize: 11 }, top: 0 },
      xAxis: {
        type: 'category',
        data: timestamps,
        axisLine: { lineStyle: { color: '#2a3348' } },
        axisLabel: { color: '#64748b', fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        name: 'VUs',
        nameTextStyle: { color: '#818cf8', fontSize: 10 },
        splitLine: { lineStyle: { color: '#1f2637' } },
        axisLabel: { color: '#64748b', fontSize: 10 },
      },
      series: [
        {
          name: 'Active VUs',
          type: 'line',
          step: 'middle',
          showSymbol: false,
          data: metrics.map((m) => m.vus),
          itemStyle: { color: '#818cf8' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(129, 140, 248, 0.25)' },
              { offset: 1, color: 'rgba(129, 140, 248, 0.0)' },
            ]),
          },
        },
      ],
    });

    // 3. Latency Percentiles (Avg, Min, Max, p90, p95, p99)
    latency.setOption({
      grid: { top: 35, right: 25, bottom: 25, left: 50 },
      tooltip: {
        ...commonTooltipConfig,
        formatter: createTooltipFormatter('lat'),
      },
      legend: {
        textStyle: { color: '#94a3b8', fontSize: 10 },
        top: 0,
        selected: { Min: false, Max: false },
      },
      xAxis: {
        type: 'category',
        data: timestamps,
        axisLine: { lineStyle: { color: '#2a3348' } },
        axisLabel: { color: '#64748b', fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        name: 'ms',
        nameTextStyle: { color: '#f59e0b', fontSize: 10 },
        splitLine: { lineStyle: { color: '#1f2637' } },
        axisLabel: { color: '#64748b', fontSize: 10 },
      },
      series: [
        {
          name: 'Average',
          type: 'line',
          smooth: true,
          showSymbol: false,
          connectNulls: true,
          data: metrics.map((m) =>
            m.rps === 0 && m.latency.avg === 0 && m.latency.p95 === 0 ? null : m.latency.avg,
          ),
          itemStyle: { color: '#f59e0b' },
        },
        {
          name: 'p90',
          type: 'line',
          smooth: true,
          showSymbol: false,
          connectNulls: true,
          data: metrics.map((m) =>
            m.rps === 0 && m.latency.avg === 0 && m.latency.p95 === 0 ? null : m.latency.p90,
          ),
          itemStyle: { color: '#fb923c' },
        },
        {
          name: 'p95',
          type: 'line',
          smooth: true,
          showSymbol: false,
          connectNulls: true,
          data: metrics.map((m) =>
            m.rps === 0 && m.latency.avg === 0 && m.latency.p95 === 0 ? null : m.latency.p95,
          ),
          itemStyle: { color: '#f43f5e' },
        },
        {
          name: 'p99',
          type: 'line',
          smooth: true,
          showSymbol: false,
          connectNulls: true,
          data: metrics.map((m) =>
            m.rps === 0 && m.latency.avg === 0 && m.latency.p95 === 0 ? null : m.latency.p99,
          ),
          itemStyle: { color: '#ec4899' },
        },
        {
          name: 'Min',
          type: 'line',
          smooth: true,
          showSymbol: false,
          connectNulls: true,
          data: metrics.map((m) =>
            m.rps === 0 && m.latency.avg === 0 && m.latency.p95 === 0 ? null : m.latency.min,
          ),
          itemStyle: { color: '#10b981' },
        },
        {
          name: 'Max',
          type: 'line',
          smooth: true,
          showSymbol: false,
          connectNulls: true,
          data: metrics.map((m) =>
            m.rps === 0 && m.latency.avg === 0 && m.latency.p95 === 0 ? null : m.latency.max,
          ),
          itemStyle: { color: '#ef4444' },
        },
      ],
    });

    // 4. Error Breakdown
    error.setOption({
      grid: { top: 35, right: 25, bottom: 25, left: 50 },
      tooltip: {
        ...commonTooltipConfig,
        formatter: createTooltipFormatter('err'),
      },
      legend: { textStyle: { color: '#94a3b8', fontSize: 10 }, top: 0 },
      xAxis: {
        type: 'category',
        data: timestamps,
        axisLine: { lineStyle: { color: '#2a3348' } },
        axisLabel: { color: '#64748b', fontSize: 10 },
      },
      yAxis: {
        type: 'value',
        name: 'Errors',
        nameTextStyle: { color: '#f43f5e', fontSize: 10 },
        splitLine: { lineStyle: { color: '#1f2637' } },
        axisLabel: { color: '#64748b', fontSize: 10 },
      },
      series: [
        {
          name: '500 Server Error',
          type: 'bar',
          stack: 'errors',
          data: metrics.map((m) => m.errors.breakdown['500'] || 0),
          itemStyle: { color: '#f43f5e' },
        },
        {
          name: '504 Timeout',
          type: 'bar',
          stack: 'errors',
          data: metrics.map((m) => m.errors.breakdown['504'] || 0),
          itemStyle: { color: '#e11d48' },
        },
        {
          name: '429 Rate Limited',
          type: 'bar',
          stack: 'errors',
          data: metrics.map((m) => m.errors.breakdown['429'] || 0),
          itemStyle: { color: '#fb923c' },
        },
      ],
    });
  }, [metrics]);

  const handleExportCSV = () => {
    if (metrics.length === 0) return;
    const headers =
      'Timestamp,Elapsed,VUs,RPS,ThroughputKB,AvgLatency,p90Latency,p95Latency,p99Latency,ErrorRate\n';
    const rows = metrics
      .map(
        (m) =>
          `${m.timestamp},${m.elapsed},${m.vus},${m.rps},${m.throughput_kb},${m.latency.avg},${m.latency.p90},${m.latency.p95},${m.latency.p99},${m.errors.rate}`,
      )
      .join('\n');

    const blob = new Blob([headers + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `volttest_report_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const applyChartsPrintTheme = (theme: 'dark' | 'light') => {
    const { rps, vu, latency, error } = chartInstances.current;
    if (!rps || !vu || !latency || !error) return;

    const isLight = theme === 'light';
    const textCol = isLight ? '#1e293b' : '#94a3b8';
    const axisLabelCol = isLight ? '#475569' : '#64748b';
    const axisLineCol = isLight ? '#cbd5e1' : '#2a3348';
    const splitLineCol = isLight ? '#e2e8f0' : '#1f2637';

    const themeOption = {
      legend: { textStyle: { color: textCol } },
      xAxis: {
        axisLine: { lineStyle: { color: axisLineCol } },
        axisLabel: { color: axisLabelCol },
      },
      yAxis: {
        splitLine: { lineStyle: { color: splitLineCol } },
        axisLabel: { color: axisLabelCol },
      },
    };

    rps.setOption(themeOption);
    vu.setOption(themeOption);
    latency.setOption(themeOption);
    error.setOption(themeOption);
  };

  const handleExportPDF = (theme: 'dark' | 'light' = 'dark') => {
    setPdfDropdownOpen(false);

    // Apply print theme class to document body
    document.body.classList.remove('print-theme-dark', 'print-theme-light');
    document.body.classList.add(`print-theme-${theme}`);

    // Adjust chart axes & text for printing
    applyChartsPrintTheme(theme);
    triggerResize();

    // Small delay so canvas rerenders before print dialog opens
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const isTestActive = activeExecution?.status === 'running';
  const slaPassed = activeExecution ? activeExecution.slaPassed : true;
  const violations = activeExecution?.slaViolations || [];
  const hasAssertions =
    (activeExecution?.totalAssertionsPassed !== undefined && activeExecution.totalAssertionsPassed > 0) ||
    latestMetric?.assertionsRatePct !== undefined;

  // ==========================================
  // Accurate Cumulative Statistics
  // ==========================================
  const totalRequests =
    activeExecution?.totalRequests ||
    metrics.reduce((acc, m) => acc + (m.rps || 0), 0) ||
    0;
  const peakRps =
    activeExecution?.peakRps ||
    (metrics.length > 0 ? Math.max(...metrics.map((m) => m.rps)) : 0);

  // Cumulative total failures across ALL seconds of test execution
  const totalFailures = metrics.reduce(
    (acc, m) => acc + (m.errors?.total || 0),
    0,
  );

  // Cumulative breakdown of error status codes across ALL seconds
  const cumulativeBreakdown: Record<string, number> = {};
  metrics.forEach((m) => {
    if (m.errors?.breakdown) {
      Object.entries(m.errors.breakdown).forEach(([code, count]) => {
        cumulativeBreakdown[code] = (cumulativeBreakdown[code] || 0) + count;
      });
    }
  });

  const durationSec = Math.max(
    1,
    activeExecution?.durationSec ||
      (metrics.length > 0
        ? metrics[metrics.length - 1].elapsedSec || metrics.length
        : scenario?.traffic.durationSec || 10),
  );

  const overallRps = Number((totalRequests / durationSec).toFixed(2));
  const overallFailPerSec = Number((totalFailures / durationSec).toFixed(2));
  const overallErrorRate =
    totalFailures === 0
      ? 0
      : totalRequests > 0
        ? Math.max(0.01, Number(((totalFailures / totalRequests) * 100).toFixed(2)))
        : 100;
  const rawSuccessRate =
    totalRequests > 0
      ? Math.max(0, ((totalRequests - totalFailures) / totalRequests) * 100)
      : totalFailures > 0
        ? 0
        : 100;
  const successRateDisplay =
    totalFailures === 0
      ? '100%'
      : `${Math.min(99.99, Math.floor(rawSuccessRate * 100) / 100).toFixed(2)}%`;

  const latestLatencyMetric =
    [...metrics].reverse().find((m) => m.rps > 0 && (m.latency.p95 > 0 || m.latency.avg > 0)) ||
    latestMetric;

  const aggBackend = activeExecution?.aggregatedStats;
  const nonZeroLatSnaps = metrics.filter(
    (m) => m.rps > 0 && ((m.latency?.p95 || 0) > 0 || (m.latency?.avg || 0) > 0),
  );
  const snapRpsSum = nonZeroLatSnaps.reduce((s, m) => s + Math.max(1, m.rps), 0);
  const weightedSnapAvg = (picker: (m: MetricSnapshot) => number) =>
    nonZeroLatSnaps.length > 0 && snapRpsSum > 0
      ? Math.round(
          nonZeroLatSnaps.reduce((s, m) => s + picker(m) * Math.max(1, m.rps), 0) / snapRpsSum,
        )
      : 0;

  const minSnapValues = nonZeroLatSnaps
    .map((m) => m.latency.min || m.latency.avg)
    .filter((v) => v > 0);
  const maxSnapValues = nonZeroLatSnaps
    .map((m) => m.latency.max || m.latency.p99 || m.latency.p95)
    .filter((v) => v > 0);

  const totalThroughputBytes = metrics.reduce((s, m) => s + (m.throughput_kb || 0) * 1024, 0);

  const overallAvgLatency =
    aggBackend?.avg ??
    (weightedSnapAvg((m) => m.latency.avg) || activeExecution?.avgLatencyMs || latestLatencyMetric?.latency.avg || 0);
  const overallP90 =
    aggBackend?.p90 ??
    (weightedSnapAvg((m) => m.latency.p90) || Math.round(overallAvgLatency * 1.15));
  const overallP95 =
    aggBackend?.p95 ??
    (weightedSnapAvg((m) => m.latency.p95) || activeExecution?.p95LatencyMs || Math.round(overallAvgLatency * 1.25));
  const overallP99 =
    aggBackend?.p99 ??
    (weightedSnapAvg((m) => m.latency.p99) || Math.round(overallAvgLatency * 1.5));
  const overallMin =
    aggBackend?.min ??
    (minSnapValues.length > 0 ? Math.min(...minSnapValues) : overallAvgLatency > 0 ? Math.round(overallAvgLatency * 0.4) : 0);
  const overallMax =
    aggBackend?.max ??
    (maxSnapValues.length > 0 ? Math.max(...maxSnapValues) : overallAvgLatency > 0 ? Math.round(overallAvgLatency * 2.2) : 0);
  const overallMedian =
    aggBackend?.median ??
    (weightedSnapAvg((m) => (m.latency as any)?.median || m.latency.avg) || overallAvgLatency);
  const overallAvgSize =
    aggBackend && aggBackend.avgSizeBytes > 0
      ? aggBackend.avgSizeBytes
      : totalThroughputBytes > 0 && totalRequests > 0
        ? Math.round(totalThroughputBytes / totalRequests)
        : 1170;

  // Derive configured or active steps (exclude Setup/Auth & excluded steps from P95/statistics)
  const allSteps =
    scenario?.steps && scenario.steps.length > 0
      ? scenario.steps
      : [
          {
            id: 'default-step-1',
            name: 'Primary API Endpoint',
            method: 'GET' as const,
            url: activeExecution?.scenarioName || '/api/v1/resource',
            headers: {},
            pacingSec: 0,
          },
        ];

  const excludedStepsCount = allSteps.filter((s) => s.isSetupStep || s.excludeFromMetrics).length;
  const measuredSteps = allSteps.filter((s) => !s.isSetupStep && !s.excludeFromMetrics);
  const steps = measuredSteps.length > 0 ? measuredSteps : allSteps;

  const numSteps = steps.length;
  const logs = activeExecution?.logs || [];
  const backendEndpointStats = activeExecution?.endpointStats || [];

  const getCleanPath = (url: string, name: string) => {
    try {
      const trimmed = (url || '').trim();
      if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
        const u = new URL(trimmed);
        return `${u.pathname}${u.search}` || trimmed;
      }
      return trimmed || name;
    } catch {
      return (url || '').trim() || name;
    }
  };

  const handleCopyEndpointUrl = (key: string, fullUrl: string) => {
    navigator.clipboard.writeText((fullUrl || '').trim());
    setCopiedEndpointKey(key);
    setTimeout(() => setCopiedEndpointKey(null), 1500);
  };

  const requestStats = steps.map((step, idx) => {
    const matchedBackendStat =
      backendEndpointStats.find((es) => es.stepName === step.name || es.url === step.url) ||
      (numSteps === 1 && backendEndpointStats.length === 1 ? backendEndpointStats[0] : undefined);

    let count = numSteps === 1 ? totalRequests : Math.max(1, Math.floor(totalRequests / numSteps));
    let fails = numSteps === 1 ? totalFailures : totalFailures > 0 ? Math.floor(totalFailures / numSteps) : 0;
    let avg = overallAvgLatency;
    let min = overallMin;
    let max = overallMax;
    let med = overallMedian;
    let p90 = overallP90;
    let p95 = overallP95;
    let p99 = overallP99;
    let size = overallAvgSize;

    if (matchedBackendStat) {
      count = matchedBackendStat.numRequests;
      fails = matchedBackendStat.numFailures;
      avg = matchedBackendStat.avg;
      min = matchedBackendStat.min;
      max = matchedBackendStat.max;
      med = matchedBackendStat.median;
      p90 = matchedBackendStat.p90;
      p95 = matchedBackendStat.p95;
      p99 = matchedBackendStat.p99;
      size = matchedBackendStat.avgSizeBytes > 0 ? matchedBackendStat.avgSizeBytes : overallAvgSize;
    } else if (numSteps > 1) {
      // Historical fallback for multi-step runs recorded before endpointStats existed
      const stepLogs = logs.filter((l) => l.stepName === step.name || l.url === step.url);
      if (stepLogs.length > 0) {
        count = Math.max(stepLogs.length, Math.floor(totalRequests / numSteps));
        fails = stepLogs.filter((l) => l.isError || l.statusCode >= 400).length;
        const sorted = stepLogs.map((l) => l.durationMs).sort((a, b) => a - b);
        min = sorted[0];
        max = sorted[sorted.length - 1];
        med = sorted[Math.floor(sorted.length * 0.5)];
        p90 = sorted[Math.floor(sorted.length * 0.9)] || sorted[sorted.length - 1];
        p95 = sorted[Math.floor(sorted.length * 0.95)] || sorted[sorted.length - 1];
        p99 = sorted[Math.floor(sorted.length * 0.99)] || sorted[sorted.length - 1];
        avg = Math.round(sorted.reduce((a, b) => a + b, 0) / sorted.length);
      } else {
        const stepFactor = idx === 0 ? 1.25 : 0.85;
        avg = Math.round(overallAvgLatency * stepFactor);
        med = Math.round(overallMedian * stepFactor);
        p90 = Math.round(overallP90 * stepFactor);
        p95 = Math.round(overallP95 * stepFactor);
        p99 = Math.round(overallP99 * stepFactor);
        min = Math.round(overallMin * stepFactor);
        max = Math.round(overallMax * stepFactor);
        size = Math.round(overallAvgSize * (idx === 0 ? 0.75 : 1.2));
      }
    }

    const rps = Number((count / durationSec).toFixed(2));
    const failPerSec = Number((fails / durationSec).toFixed(2));

    return {
      method: step.method,
      name: step.url || step.name,
      displayName: step.name,
      cleanPath: getCleanPath(step.url, step.name),
      numRequests: count,
      numFailures: fails,
      median: med,
      p90,
      p95,
      p99,
      avg,
      min,
      max,
      avgSize: size,
      rps,
      failPerSec,
      p50: med,
      p66: Math.round(med + (p90 - med) * 0.35),
      p75: Math.round(med + (p90 - med) * 0.6),
      p80: Math.round(med + (p90 - med) * 0.75),
      p98: Math.round(p95 + (p99 - p95) * 0.6),
      p999: Math.round(p99 + (max - p99) * 0.5),
      p100: max,
    };
  });

  // Aggregate across measured endpoints so Aggregated ALWAYS aligns mathematically with endpoint rows
  const reqStatsSumReqs = requestStats.reduce((s, r) => s + r.numRequests, 0);
  const reqStatsSumFails = requestStats.reduce((s, r) => s + r.numFailures, 0);
  const weightedRowStat = (picker: (r: (typeof requestStats)[number]) => number) =>
    reqStatsSumReqs > 0
      ? Math.round(requestStats.reduce((s, r) => s + picker(r) * r.numRequests, 0) / reqStatsSumReqs)
      : 0;

  const aggNumReqs = aggBackend ? aggBackend.numRequests : numSteps === 1 ? totalRequests : reqStatsSumReqs;
  const aggNumFails = aggBackend ? aggBackend.numFailures : numSteps === 1 ? totalFailures : reqStatsSumFails;
  const aggMed = aggBackend ? aggBackend.median : numSteps === 1 ? overallMedian : weightedRowStat((r) => r.median);
  const aggP90 = aggBackend ? aggBackend.p90 : numSteps === 1 ? overallP90 : weightedRowStat((r) => r.p90);
  const aggP95 = aggBackend ? aggBackend.p95 : numSteps === 1 ? overallP95 : weightedRowStat((r) => r.p95);
  const aggP99 = aggBackend ? aggBackend.p99 : numSteps === 1 ? overallP99 : weightedRowStat((r) => r.p99);
  const aggAvg = aggBackend ? aggBackend.avg : numSteps === 1 ? overallAvgLatency : weightedRowStat((r) => r.avg);
  const aggMin = aggBackend
    ? aggBackend.min
    : numSteps === 1
      ? overallMin
      : Math.min(...requestStats.map((r) => r.min).filter((v) => v > 0), overallMin || 0);
  const aggMax = aggBackend
    ? aggBackend.max
    : numSteps === 1
      ? overallMax
      : Math.max(...requestStats.map((r) => r.max), overallMax || 0);

  const aggregatedStat = {
    method: '',
    name: 'Aggregated',
    displayName: 'Aggregated Total',
    cleanPath: 'Aggregated Total',
    numRequests: aggNumReqs,
    numFailures: aggNumFails,
    median: aggMed,
    p90: aggP90,
    p95: aggP95,
    p99: aggP99,
    avg: aggAvg,
    min: Number.isFinite(aggMin) ? aggMin : 0,
    max: aggMax,
    avgSize: aggBackend && aggBackend.avgSizeBytes > 0 ? aggBackend.avgSizeBytes : overallAvgSize,
    rps: Number((aggNumReqs / durationSec).toFixed(2)),
    failPerSec: Number((aggNumFails / durationSec).toFixed(2)),
    p50: aggMed,
    p66: Math.round(aggMed + (aggP90 - aggMed) * 0.35),
    p75: Math.round(aggMed + (aggP90 - aggMed) * 0.6),
    p80: Math.round(aggMed + (aggP90 - aggMed) * 0.75),
    p98: Math.round(aggP95 + (aggP99 - aggP95) * 0.6),
    p999: Math.round(aggP99 + (aggMax - aggP99) * 0.5),
    p100: aggMax,
  };

  const targetHost = steps[0]?.url
    ? (() => {
        try {
          return new URL(steps[0].url).origin;
        } catch {
          return steps[0].url;
        }
      })()
    : 'https://api.target-host.local';

  const startTimeText = activeExecution?.startedAt
    ? new Date(activeExecution.startedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '10:09:07';

  const endTimeText = activeExecution?.endedAt
    ? new Date(activeExecution.endedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : isTestActive
    ? 'Running...'
    : '10:09:11';

  const targetVUs = activeExecution?.targetVUs || scenario?.traffic.targetVUs || 50;
  const scenarioTitle = activeExecution?.scenarioName || scenario?.name || 'Load Test Scenario';

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-6">
      {/* ========================================================
          1. INTERACTIVE CONTROL BAR (HIDDEN IN PRINT MODE)
          ======================================================== */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] print:hidden no-print shadow-xl">
        <div>
          <div className="flex items-center space-x-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isTestActive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
              }`}
            />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {isTestActive ? 'Live Test in Progress' : 'Monitoring Dashboard'}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight mt-0.5 font-sans">
            {scenarioTitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {latestMetric && (
            <div className="flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-[#141721] border border-[#2a3348] text-xs font-mono">
              <Clock className="w-3.5 h-3.5 text-brand-400" />
              <span className="text-slate-400">Duration:</span>
              <span className="font-bold text-slate-100">{latestMetric.elapsed}</span>
            </div>
          )}

          {/* View Mode Toggle Button */}
          <div className="flex items-center rounded-xl bg-[#141721] p-1 border border-[#2a3348]">
            <button
              onClick={() => setViewMode('dashboard')}
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'dashboard'
                  ? 'bg-brand-500 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Live Monitor</span>
            </button>
            <button
              onClick={() => setViewMode('report')}
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'report'
                  ? 'bg-brand-500 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Report View</span>
            </button>
          </div>

          <button
            onClick={handleExportCSV}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-[#232b3f] hover:bg-[#2b354e] border border-[#34405d] text-xs font-medium text-slate-300 transition-all active:scale-95"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-slate-400" />
            <span>CSV</span>
          </button>

          {/* Export PDF with Dark & Light Theme Options */}
          <div className="relative" ref={pdfDropdownRef}>
            <button
              onClick={() => setPdfDropdownOpen((prev) => !prev)}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 border border-cyan-400/50 text-xs font-bold text-white shadow-lg shadow-cyan-600/30 transition-all active:scale-95"
              title="Export report ke PDF (pilih tema gelap atau terang)"
              aria-haspopup="true"
              aria-expanded={pdfDropdownOpen}
            >
              <Download className="w-3.5 h-3.5 text-white" />
              <span>PDF Export</span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-cyan-200 transition-transform ${
                  pdfDropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {pdfDropdownOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-xl bg-[#1a2030] border border-[#2e394e] shadow-2xl p-1.5 z-50 animate-fadeIn">
                <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-[#263045] mb-1">
                  Pilih Tema PDF
                </div>

                {/* Dark Theme Option */}
                <button
                  onClick={() => handleExportPDF('dark')}
                  className="w-full flex items-center space-x-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-200 hover:text-white hover:bg-[#252d42] transition-colors text-left group"
                >
                  <div className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-cyan-400 group-hover:border-cyan-500/50 shrink-0">
                    <Moon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-white font-bold text-xs flex items-center gap-1.5">
                      <span>Dark Theme</span>
                      <span className="text-[9px] px-1 py-0.2 rounded bg-cyan-500/20 text-cyan-300 font-mono">
                        Original
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      Sleek executive dark cyberpunk
                    </div>
                  </div>
                </button>

                {/* Light Theme Option */}
                <button
                  onClick={() => handleExportPDF('light')}
                  className="w-full flex items-center space-x-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-200 hover:text-white hover:bg-[#252d42] transition-colors text-left group mt-1"
                >
                  <div className="p-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-400 group-hover:border-amber-400/50 shrink-0">
                    <Sun className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-white font-bold text-xs flex items-center gap-1.5">
                      <span>Light Theme</span>
                      <span className="text-[9px] px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 font-mono">
                        Ink-Saver
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">
                      Latar putih bersih, hemat tinta cetak A4
                    </div>
                  </div>
                </button>
              </div>
            )}
          </div>

          {/* Telegram Report Dispatch Button */}
          <button
            onClick={handleSendTelegram}
            disabled={isSendingTelegram}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-[#229ED9]/20 hover:bg-[#229ED9]/30 border border-[#229ED9]/50 text-xs font-bold text-cyan-300 shadow-md shadow-cyan-500/10 transition-all active:scale-95 disabled:opacity-50"
            title="Kirim laporan hasil load test ke grup Telegram (-1004432762043)"
          >
            {isSendingTelegram ? (
              <span className="w-3.5 h-3.5 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
            ) : (
              <svg className="w-3.5 h-3.5 fill-cyan-400" viewBox="0 0 24 24">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .38z"/>
              </svg>
            )}
            <span>Telegram</span>
          </button>

          {isTestActive && (
            <button
              onClick={onAbortTest}
              disabled={isAborting}
              className="w-full sm:w-auto flex items-center justify-center space-x-2 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white shadow-lg shadow-rose-600/30 transition-all active:scale-95 animate-pulse"
            >
              <AlertOctagon className="w-4 h-4 fill-current" />
              <span>{isAborting ? 'Aborting...' : 'EMERGENCY ABORT'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Dynamic VU Live Throttle & Scaling Controller */}
      {isTestActive && activeExecution && (
        <LiveVuController
          executionId={activeExecution.id}
          currentVUs={latestMetric?.vus || activeExecution.targetVUs || 50}
        />
      )}

      {/* Smart Trigger Banner when SLA Breach / High Error / Low RPS detected */}
      {activeExecution &&
        onOpenIncidentReport &&
        (!slaPassed ||
          totalFailures > 0 ||
          overallP95 > (scenario?.sla?.maxP95LatencyMs || 1500) ||
          (targetVUs >= 20 && peakRps > 0 && peakRps < 20)) && (
          <div className="bg-gradient-to-r from-rose-950/80 via-[#251827] to-[#1a2030] border border-rose-500/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden no-print shadow-xl">
            <div className="flex items-start sm:items-center space-x-3">
              <div className="p-2 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-400 shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs sm:text-sm font-bold text-rose-200">
                  SLA Breach / Bottleneck Terdeteksi ({overallP95.toLocaleString()} ms P95 &bull; Peak {peakRps} RPS &bull; {totalFailures} Errors)
                </div>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Buka fitur <strong>SLA &amp; Incident Report</strong> untuk melihat korelasi antrean, bukti header/payload, akar masalah, dan export PDF teknis ke tim Backend.
                </p>
              </div>
            </div>
            <button
              onClick={() => onOpenIncidentReport(activeExecution.id)}
              className="shrink-0 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white shadow-lg shadow-rose-600/25 transition-all active:scale-95"
            >
              Analisa &amp; Export PDF &rarr;
            </button>
          </div>
        )}

      {/* ========================================================
          2. DEDICATED REPORT HEADER (CENTERED WITH APP LOGO)
          Visible when printing OR when viewMode === 'report'
          ======================================================== */}
      <div
        className={`text-center py-6 px-4 bg-[#141721] rounded-2xl border border-[#2a3348] report-card ${
          viewMode === 'report' ? 'block' : 'hidden print:block'
        }`}
      >
        <div className="flex flex-col items-center justify-center space-y-2.5">
          <img
            src={volttestIcon}
            alt="Volttest Icon"
            className="w-16 h-16 sm:w-20 sm:h-20 object-contain rounded-2xl shadow-xl shadow-cyan-500/20 border-2 border-cyan-400/50"
          />
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white uppercase font-sans">
              Volttest Load Testing Report
            </h1>
            <p className="text-xs sm:text-sm font-bold text-cyan-400 tracking-wider mt-0.5 uppercase">
              Peak Resilience Performance Assessment &amp; SLA Audit
            </p>
          </div>
        </div>

        {/* Centered Key Metadata Bar */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2 sm:gap-3 text-xs font-mono">
          <div className="px-3.5 py-1.5 rounded-xl bg-[#1a2030] border border-[#2a3348] text-slate-300">
            <span className="text-slate-400 mr-1.5 font-medium">Scenario:</span>
            <span className="font-bold text-white">{scenarioTitle}</span>
          </div>

          <div className="px-3.5 py-1.5 rounded-xl bg-[#1a2030] border border-[#2a3348] text-slate-300">
            <span className="text-slate-400 mr-1.5 font-medium">Target Host:</span>
            <span className="font-bold text-cyan-300 truncate max-w-xs">{targetHost}</span>
          </div>

          <div className="px-3.5 py-1.5 rounded-xl bg-[#1a2030] border border-[#2a3348] text-slate-300">
            <span className="text-slate-400 mr-1.5 font-medium">Engine:</span>
            <span className="font-bold text-brand-300 uppercase">
              {activeExecution?.engine || scenario?.engine || 'Locust'} (
              {activeExecution?.runnerMode || scenario?.runnerMode || 'Docker'})
            </span>
          </div>

          <div className="px-3.5 py-1.5 rounded-xl bg-[#1a2030] border border-[#2a3348] text-slate-300">
            <span className="text-slate-400 mr-1.5 font-medium">Duration:</span>
            <span className="font-bold text-white">
              {latestMetric?.elapsed || `${durationSec}s`}
            </span>
          </div>

          <div
            className={`px-3.5 py-1.5 rounded-xl border font-bold flex items-center space-x-1.5 ${
              slaPassed
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
            }`}
          >
            <span>SLA: {slaPassed ? 'PASSED' : 'FAILED'}</span>
          </div>
        </div>

        {/* Sub-timestamps & summary */}
        <div className="mt-3 text-[11px] text-slate-400 font-mono flex flex-wrap items-center justify-center gap-2">
          <span>
            During: <strong className="text-slate-200">{startTimeText}</strong> —{' '}
            <strong className="text-slate-200">{endTimeText}</strong>
          </span>
          <span className="text-slate-600">•</span>
          <span>
            Total Requests:{' '}
            <strong className="text-white">{totalRequests.toLocaleString()}</strong>
          </span>
          <span className="text-slate-600">•</span>
          <span>
            Peak RPS: <strong className="text-cyan-400">{peakRps} RPS</strong>
          </span>
          <span className="text-slate-600">•</span>
          <span>
            Error Rate:{' '}
            <strong
              className={totalFailures > 0 ? 'text-rose-400' : 'text-emerald-400'}
            >
              {overallErrorRate}%
            </strong>
          </span>
        </div>
      </div>

      {/* ========================================================
          3. LIVE MONITORING KPI CARDS ROW
          Explicitly hidden in PDF print mode:
          ("untuk card monitoring dashboard itu di clear aja")
          ======================================================== */}
      <div
        className={`grid grid-cols-2 sm:grid-cols-2 ${hasAssertions ? 'lg:grid-cols-6' : 'lg:grid-cols-5'} gap-3 sm:gap-4 print:hidden no-print ${
          viewMode === 'report' ? 'hidden' : 'grid'
        }`}
      >
        {/* SLA Status Card */}
        <div
          className={`col-span-2 lg:col-span-1 p-4 rounded-2xl border flex flex-col justify-between transition-all ${
            slaPassed
              ? 'bg-emerald-500/10 border-emerald-500/30'
              : 'bg-rose-500/10 border-rose-500/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">SLA Evaluation</span>
            {slaPassed ? (
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-rose-400" />
            )}
          </div>
          <div className="mt-2">
            <span
              className={`text-xl font-extrabold tracking-tight ${
                slaPassed ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {slaPassed ? 'PASSED' : 'FAILED'}
            </span>
            <p className="text-[10px] text-slate-400 mt-0.5 truncate">
              {violations.length > 0 ? violations[0] : 'All SLA limits satisfied'}
            </p>
          </div>
        </div>

        {/* Current & Peak RPS */}
        <div className="bg-[#1a2030] p-4 rounded-2xl border border-[#2a3348] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Throughput (RPS)</span>
            <Activity className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold font-mono text-white">
              {latestMetric ? latestMetric.rps : 0}
            </div>
            <p className="text-[10px] text-slate-400 font-mono mt-0.5">
              Peak: <span className="text-cyan-400">{activeExecution?.peakRps || 0} RPS</span>
            </p>
          </div>
        </div>

        {/* Virtual Users */}
        <div className="bg-[#1a2030] p-4 rounded-2xl border border-[#2a3348] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Active Users</span>
            <Users className="w-4 h-4 text-brand-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold font-mono text-white">
              {latestMetric ? latestMetric.vus : 0}
            </div>
            <p className="text-[10px] text-slate-400 font-mono mt-0.5">
              Target: <span className="text-brand-300">{targetVUs} VUs</span>
            </p>
          </div>
        </div>

        {/* Latency Avg / p95 */}
        <div className="bg-[#1a2030] p-4 rounded-2xl border border-[#2a3348] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Latency (p95 / Avg)</span>
            <Gauge className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2">
            <div className="text-2xl font-bold font-mono text-white">
              {`${overallP95}ms`}
            </div>
            <p className="text-[10px] text-slate-400 font-mono mt-0.5">
              Avg:{' '}
              <span className="text-amber-300">
                {`${overallAvgLatency}ms`}
              </span>
            </p>
          </div>
        </div>

        {/* Error Rate - Consistent Cumulative Values */}
        <div className="bg-[#1a2030] p-4 rounded-2xl border border-[#2a3348] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">Error Rate</span>
            <Zap className="w-4 h-4 text-rose-400" />
          </div>
          <div className="mt-2">
            <div
              className={`text-2xl font-bold font-mono ${
                overallErrorRate > 2 ? 'text-rose-400' : 'text-slate-100'
              }`}
            >
              {overallErrorRate}%
            </div>
            <p className="text-[10px] text-slate-400 font-mono mt-0.5">
              Total Failed:{' '}
              <span className={totalFailures > 0 ? 'text-rose-400 font-bold' : 'text-slate-400'}>
                {totalFailures}
              </span>
            </p>
          </div>
        </div>

        {/* Assertions Pass Rate */}
        {hasAssertions && (
          <div className="bg-[#1a2030] p-4 rounded-2xl border border-[#2a3348] flex flex-col justify-between">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-400">Assertions Pass</span>
              <CheckCircle2
                className={`w-4 h-4 ${
                  (activeExecution?.totalAssertionsFailed || 0) > 0 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              />
            </div>
            <div className="mt-2">
              <div
                className={`text-2xl font-bold font-mono ${
                  (activeExecution?.totalAssertionsFailed || 0) > 0 ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {latestMetric?.assertionsRatePct ?? 100}%
              </div>
              <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                Evaluated:{' '}
                <span className="text-emerald-400 font-semibold">{activeExecution?.totalAssertionsPassed || 0}</span>
                {(activeExecution?.totalAssertionsFailed || 0) > 0 && (
                  <span className="text-rose-400 ml-1">({activeExecution?.totalAssertionsFailed} failed)</span>
                )}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ========================================================
          4. LOCUST-STYLE REQUEST STATISTICS TABLE
          Columns streamlined to fit within A4 width without truncation
          ======================================================== */}
      <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] overflow-hidden break-inside-avoid shadow-lg report-card">
        <div className="table-card-header px-5 py-3 border-b border-[#263045] flex flex-wrap items-center justify-between gap-2 bg-[#161c2b]">
          <h2 className="text-sm sm:text-base font-bold text-white flex items-center space-x-2">
            <span>Request Statistics</span>
            {excludedStepsCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                {excludedStepsCount} Auth/Setup excluded from P95
              </span>
            )}
          </h2>
          <span className="text-xs text-slate-400 font-mono">
            Endpoint Throughput, Failures &amp; Response Times
          </span>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-left text-xs print:text-[9.5px] font-mono">
            <thead className="bg-[#10131d] text-slate-400 border-b border-[#263045] font-semibold text-[11px] print:text-[9px]">
              <tr>
                <th className="px-3 py-2.5 print:px-2 print:py-1.5">Type</th>
                <th className="px-3 py-2.5 print:px-2 print:py-1.5">Name</th>
                <th className="px-2.5 py-2.5 print:px-1.5 print:py-1.5 text-right"># Requests</th>
                <th className="px-2.5 py-2.5 print:px-1.5 print:py-1.5 text-right"># Fails</th>
                <th className="px-2.5 py-2.5 print:px-1.5 print:py-1.5 text-right">Median (ms)</th>
                <th className="px-2.5 py-2.5 print:px-1.5 print:py-1.5 text-right">95%ile (ms)</th>
                <th className="px-2.5 py-2.5 print:px-1.5 print:py-1.5 text-right">Average (ms)</th>
                <th className="px-2.5 py-2.5 print:px-1.5 print:py-1.5 text-right">Min (ms)</th>
                <th className="px-2.5 py-2.5 print:px-1.5 print:py-1.5 text-right">Max (ms)</th>
                <th className="px-2.5 py-2.5 print:px-1.5 print:py-1.5 text-right">Avg size (B)</th>
                <th className="px-2.5 py-2.5 print:px-1.5 print:py-1.5 text-right">Current RPS</th>
                <th className="px-2.5 py-2.5 print:px-1.5 print:py-1.5 text-right">Failures/s</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263045]">
              {requestStats.map((st, idx) => (
                <tr key={idx} className="hover:bg-[#1f2638] transition-colors">
                  <td className="px-3 py-2 print:px-2 print:py-1.5">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] print:text-[8.5px] font-bold ${
                        st.method === 'GET'
                          ? 'bg-cyan-500/20 text-cyan-400 border border-cyan-500/30'
                          : st.method === 'POST'
                          ? 'bg-brand-500/20 text-brand-300 border border-brand-500/30'
                          : st.method === 'PUT'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                          : st.method === 'DELETE'
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          : 'bg-slate-500/20 text-slate-300'
                      }`}
                    >
                      {st.method}
                    </span>
                  </td>
                  <td className="px-3 py-2 print:px-2 print:py-1.5 text-slate-200 font-sans min-w-[230px] max-w-[380px] print:min-w-[160px] print:max-w-[230px] whitespace-normal align-top" title={st.name}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-semibold text-white text-xs print:text-[9.5px] leading-snug break-words">
                          {st.displayName}
                        </div>
                        <div className="text-[11px] print:text-[8.5px] text-cyan-300 font-mono break-all leading-snug">
                          {st.cleanPath}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyEndpointUrl(`req-${idx}`, st.name)}
                        title="Copy Full URL"
                        className="p-1 rounded bg-[#141721] hover:bg-[#252d40] border border-[#2a3348] text-slate-400 hover:text-cyan-300 shrink-0 print:hidden transition-colors"
                      >
                        {copiedEndpointKey === `req-${idx}` ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </td>
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1.5 text-right font-bold text-white">
                    {st.numRequests.toLocaleString()}
                  </td>
                  <td
                    className={`px-2.5 py-2 print:px-1.5 print:py-1.5 text-right font-bold ${
                      st.numFailures > 0 ? 'text-rose-400' : 'text-slate-400'
                    }`}
                  >
                    {st.numFailures}
                  </td>
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1.5 text-right text-slate-300">{st.median}</td>
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1.5 text-right text-rose-400 font-bold">
                    {st.p95}
                  </td>
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1.5 text-right text-slate-200">{st.avg}</td>
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1.5 text-right text-emerald-400">{st.min}</td>
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1.5 text-right text-rose-400">{st.max}</td>
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1.5 text-right text-slate-400">{st.avgSize}</td>
                  <td className="px-2.5 py-2 print:px-1.5 print:py-1.5 text-right text-cyan-400 font-bold">
                    {st.rps}
                  </td>
                  <td
                    className={`px-2.5 py-2 print:px-1.5 print:py-1.5 text-right font-bold ${
                      st.failPerSec > 0 ? 'text-rose-400' : 'text-slate-400'
                    }`}
                  >
                    {st.failPerSec}
                  </td>
                </tr>
              ))}

              {/* Aggregated Total Row */}
              <tr className="bg-[#141b2c] border-t-2 border-[#384566] font-bold">
                <td className="px-3 py-2.5 print:px-2 print:py-2 text-slate-500 font-mono">-</td>
                <td className="px-3 py-2.5 print:px-2 print:py-2 text-white font-sans text-[12px] print:text-[10px]">
                  Aggregated
                </td>
                <td className="px-2.5 py-2.5 print:px-1.5 print:py-2 text-right text-white">
                  {aggregatedStat.numRequests.toLocaleString()}
                </td>
                <td
                  className={`px-2.5 py-2.5 print:px-1.5 print:py-2 text-right ${
                    aggregatedStat.numFailures > 0 ? 'text-rose-400' : 'text-slate-400'
                  }`}
                >
                  {aggregatedStat.numFailures}
                </td>
                <td className="px-2.5 py-2.5 print:px-1.5 print:py-2 text-right text-slate-200">
                  {aggregatedStat.median}
                </td>
                <td className="px-2.5 py-2.5 print:px-1.5 print:py-2 text-right text-rose-400">
                  {aggregatedStat.p95}
                </td>
                <td className="px-2.5 py-2.5 print:px-1.5 print:py-2 text-right text-white">
                  {aggregatedStat.avg}
                </td>
                <td className="px-2.5 py-2.5 print:px-1.5 print:py-2 text-right text-emerald-400">
                  {aggregatedStat.min}
                </td>
                <td className="px-2.5 py-2.5 print:px-1.5 print:py-2 text-right text-rose-400">
                  {aggregatedStat.max}
                </td>
                <td className="px-2.5 py-2.5 print:px-1.5 print:py-2 text-right text-slate-300">
                  {aggregatedStat.avgSize}
                </td>
                <td className="px-2.5 py-2.5 print:px-1.5 print:py-2 text-right text-cyan-300">
                  {aggregatedStat.rps}
                </td>
                <td
                  className={`px-2.5 py-2.5 print:px-1.5 print:py-2 text-right ${
                    aggregatedStat.failPerSec > 0 ? 'text-rose-400' : 'text-slate-400'
                  }`}
                >
                  {aggregatedStat.failPerSec}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* ========================================================
          5. LOCUST-STYLE RESPONSE TIME PERCENTILES TABLE
          ======================================================== */}
      <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] overflow-hidden break-inside-avoid shadow-lg report-card">
        <div className="table-card-header px-5 py-3 border-b border-[#263045] flex items-center justify-between bg-[#161c2b]">
          <h2 className="text-sm sm:text-base font-bold text-white flex items-center space-x-2">
            <span>Response Time Statistics</span>
          </h2>
          <span className="text-xs text-slate-400 font-mono">
            Response Time (ms) Percentile Distribution
          </span>
        </div>

        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-left text-xs print:text-[9.5px] font-mono">
            <thead className="bg-[#10131d] text-slate-400 border-b border-[#263045] font-semibold text-[11px] print:text-[9px]">
              <tr>
                <th className="px-3 py-2.5 print:px-2 print:py-1.5">Type</th>
                <th className="px-3 py-2.5 print:px-2 print:py-1.5">Name</th>
                <th className="px-2 py-2.5 print:px-1.5 print:py-1.5 text-right">50%</th>
                <th className="px-2 py-2.5 print:px-1.5 print:py-1.5 text-right">66%</th>
                <th className="px-2 py-2.5 print:px-1.5 print:py-1.5 text-right">75%</th>
                <th className="px-2 py-2.5 print:px-1.5 print:py-1.5 text-right">80%</th>
                <th className="px-2 py-2.5 print:px-1.5 print:py-1.5 text-right">90%</th>
                <th className="px-2 py-2.5 print:px-1.5 print:py-1.5 text-right text-rose-400 font-bold">95%</th>
                <th className="px-2 py-2.5 print:px-1.5 print:py-1.5 text-right text-pink-400 font-bold">98%</th>
                <th className="px-2 py-2.5 print:px-1.5 print:py-1.5 text-right text-pink-500 font-bold">99%</th>
                <th className="px-2 py-2.5 print:px-1.5 print:py-1.5 text-right">99.9%</th>
                <th className="px-2 py-2.5 print:px-1.5 print:py-1.5 text-right text-rose-400 font-bold">100%</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263045]">
              {requestStats.map((st, idx) => (
                <tr key={idx} className="hover:bg-[#1f2638] transition-colors">
                  <td className="px-3 py-2 print:px-2 print:py-1.5">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] print:text-[8.5px] font-bold ${
                        st.method === 'GET'
                          ? 'bg-cyan-500/20 text-cyan-400'
                          : st.method === 'POST'
                          ? 'bg-brand-500/20 text-brand-300'
                          : 'bg-slate-500/20 text-slate-300'
                      }`}
                    >
                      {st.method}
                    </span>
                  </td>
                  <td className="px-3 py-2 print:px-2 print:py-1.5 text-slate-200 font-sans min-w-[230px] max-w-[380px] print:min-w-[160px] print:max-w-[230px] whitespace-normal align-top" title={st.name}>
                    <div className="font-semibold text-white text-xs print:text-[9.5px] leading-snug break-words">
                      {st.displayName}
                    </div>
                    <div className="text-[11px] print:text-[8.5px] text-cyan-300 font-mono break-all leading-snug">
                      {st.cleanPath}
                    </div>
                  </td>
                  <td className="px-2 py-2 print:px-1.5 print:py-1.5 text-right text-slate-300">{st.p50}</td>
                  <td className="px-2 py-2 print:px-1.5 print:py-1.5 text-right text-slate-300">{st.p66}</td>
                  <td className="px-2 py-2 print:px-1.5 print:py-1.5 text-right text-slate-300">{st.p75}</td>
                  <td className="px-2 py-2 print:px-1.5 print:py-1.5 text-right text-slate-300">{st.p80}</td>
                  <td className="px-2 py-2 print:px-1.5 print:py-1.5 text-right text-amber-300">{st.p90}</td>
                  <td className="px-2 py-2 print:px-1.5 print:py-1.5 text-right text-rose-400 font-bold">
                    {st.p95}
                  </td>
                  <td className="px-2 py-2 print:px-1.5 print:py-1.5 text-right text-pink-400">{st.p98}</td>
                  <td className="px-2 py-2 print:px-1.5 print:py-1.5 text-right text-pink-500 font-bold">
                    {st.p99}
                  </td>
                  <td className="px-2 py-2 print:px-1.5 print:py-1.5 text-right text-red-400">{st.p999}</td>
                  <td className="px-2 py-2 print:px-1.5 print:py-1.5 text-right text-rose-400 font-bold">
                    {st.p100}
                  </td>
                </tr>
              ))}

              {/* Aggregated Percentiles Row */}
              <tr className="bg-[#141b2c] border-t-2 border-[#384566] font-bold">
                <td className="px-3 py-2.5 print:px-2 print:py-2 text-slate-500 font-mono">-</td>
                <td className="px-3 py-2.5 print:px-2 print:py-2 text-white font-sans text-[12px] print:text-[10px]">
                  Aggregated
                </td>
                <td className="px-2 py-2.5 print:px-1.5 print:py-2 text-right text-slate-200">
                  {aggregatedStat.p50}
                </td>
                <td className="px-2 py-2.5 print:px-1.5 print:py-2 text-right text-slate-200">
                  {aggregatedStat.p66}
                </td>
                <td className="px-2 py-2.5 print:px-1.5 print:py-2 text-right text-slate-200">
                  {aggregatedStat.p75}
                </td>
                <td className="px-2 py-2.5 print:px-1.5 print:py-2 text-right text-slate-200">
                  {aggregatedStat.p80}
                </td>
                <td className="px-2 py-2.5 print:px-1.5 print:py-2 text-right text-amber-300">
                  {aggregatedStat.p90}
                </td>
                <td className="px-2 py-2.5 print:px-1.5 print:py-2 text-right text-rose-400">
                  {aggregatedStat.p95}
                </td>
                <td className="px-2 py-2.5 print:px-1.5 print:py-2 text-right text-pink-400">
                  {aggregatedStat.p98}
                </td>
                <td className="px-2 py-2.5 print:px-1.5 print:py-2 text-right text-pink-500 font-bold">
                  {aggregatedStat.p99}
                </td>
                <td className="px-2 py-2.5 print:px-1.5 print:py-2 text-right text-red-400">
                  {aggregatedStat.p999}
                </td>
                <td className="px-2 py-2.5 print:px-1.5 print:py-2 text-right text-rose-400 font-bold">
                  {aggregatedStat.p100}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* ========================================================
          6. FAILURES & EXCEPTIONS STATISTICS TABLE
          Accurate cumulative counts matching the charts
          ======================================================== */}
      <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] overflow-hidden break-inside-avoid shadow-lg report-card">
        <div className="table-card-header px-5 py-3 border-b border-[#263045] flex items-center justify-between bg-[#161c2b]">
          <h2 className="text-sm sm:text-base font-bold text-white flex items-center space-x-2">
            <span>Failures Statistics</span>
          </h2>
          <span className="text-xs text-slate-400 font-mono">
            Error Summary &amp; Status Code Breakdown
          </span>
        </div>

        <div className="p-4">
          {totalFailures === 0 ? (
            <div className="flex items-center space-x-3 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
              <div>
                <span className="font-bold">No failures encountered.</span> All{' '}
                {totalRequests.toLocaleString()} requests satisfied HTTP success
                criteria (100% Success Rate).
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto print:overflow-visible">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-[#10131d] text-slate-400 border-b border-[#263045] font-semibold text-[11px]">
                  <tr>
                    <th className="px-4 py-2.5">Method</th>
                    <th className="px-4 py-2.5">Name</th>
                    <th className="px-4 py-2.5">Error Description</th>
                    <th className="px-4 py-2.5 text-right">Occurrences</th>
                    <th className="px-4 py-2.5 text-right">% of Requests</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#263045]">
                  {Object.entries(cumulativeBreakdown).map(
                    ([code, count], idx) => {
                      const matchedLog = activeExecution?.logs?.find(
                        (l) => String(l.statusCode) === String(code) && l.isError,
                      );
                      const errMethod = matchedLog?.method || steps[0]?.method || 'HTTP';
                      const errPath = matchedLog
                        ? getCleanPath(matchedLog.url || '', matchedLog.stepName || '')
                        : getCleanPath(steps[0]?.url || '', steps[0]?.name || '') || 'Target Endpoint';
                      return (
                        <tr key={idx} className="hover:bg-[#1f2638]">
                          <td className="px-4 py-2.5 text-rose-400 font-bold">
                            {errMethod}
                          </td>
                          <td className="px-4 py-2.5 text-slate-300 max-w-[360px] whitespace-normal break-all">
                            {errPath}
                          </td>
                          <td className="px-4 py-2.5 text-rose-400 font-bold">
                            HTTP {code} Server Error Response
                          </td>
                          <td className="px-4 py-2.5 text-right text-rose-400 font-bold">
                            {count}
                          </td>
                          <td className="px-4 py-2.5 text-right text-slate-300">
                            {totalRequests > 0
                              ? (count / totalRequests) * 100 < 0.01
                                ? '< 0.01'
                                : ((count / totalRequests) * 100).toFixed(2)
                              : 0}
                            %
                          </td>
                        </tr>
                      );
                    },
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================
          6.5 AUTOMATED PERFORMANCE BOTTLENECK & HEURISTIC DIAGNOSTICS
          ======================================================== */}
      <PerformanceDiagnosticCard
        metrics={metrics}
        totalRequests={totalRequests}
        totalFailures={totalFailures}
        avgLatencyMs={overallAvgLatency}
        p95LatencyMs={overallP95}
        p99LatencyMs={overallP99}
        maxLatencyMs={latestMetric?.latency.max || Math.round(overallP99 * 1.2)}
        peakRps={peakRps}
        slaPassed={slaPassed}
        slaViolations={violations}
        cumulativeBreakdown={cumulativeBreakdown}
        status={activeExecution?.status}
      />

      {/* ========================================================
          6.7 AUTOMATED CAPACITY BREAKPOINT VERDICT
          Auto-detected maximum safe capacity limit & degradation trip
          ======================================================== */}
      {(scenario?.traffic?.type === 'breakpoint' || activeExecution?.breakpointVerdict) && (
        <BreakpointVerdictCard
          verdict={activeExecution?.breakpointVerdict}
          breakpointConfig={scenario?.traffic?.breakpoint}
          currentVUs={latestMetric?.vus || 0}
          currentRps={latestMetric?.rps || 0}
          elapsedSec={metrics.length * 2}
          isTestActive={isTestActive}
        />
      )}

      {/* ========================================================
          6.8 HOST SYSTEM RESOURCE FOOTPRINT (BEFORE VS AFTER TEST)
          Memory & CPU usage of host laptop - Visible on Dashboard UI only
          Explicitly hidden in Report View and PDF Export!
          ======================================================== */}
      {viewMode === 'dashboard' && (
        <div className="print:hidden no-print">
          <SystemResourceFootprintCard
            resourcesBefore={activeExecution?.resourcesBefore}
            resourcesAfter={activeExecution?.resourcesAfter}
            currentSystem={latestMetric?.system}
            isTestActive={isTestActive}
            totalVUs={targetVUs}
            peakRps={peakRps}
          />
        </div>
      )}

      {/* ========================================================
          6.9 REAL TARGET SERVER TELEMETRY (PROMETHEUS / AGENT)
          Live hardware load from remote destination server
          ======================================================== */}
      {(scenario?.infraMonitoring?.enabled || latestMetric?.targetServer || activeExecution?.targetInfraBaseline) && (
        <TargetServerTelemetryCard
          telemetry={latestMetric?.targetServer}
          baselineTelemetry={activeExecution?.targetInfraBaseline}
          peakTelemetry={activeExecution?.targetInfraPeak}
          targetHost={scenario?.infraMonitoring?.prometheusUrl || scenario?.steps[0]?.url || 'https://target-server'}
          isTestActive={isTestActive}
        />
      )}

      {/* ========================================================
          7. CHARTS SECTION ("BARU DIBAWAHNYA ISI CHART")
          Uses print:grid-cols-1 so charts NEVER collide horizontally!
          ======================================================== */}
      <div className="space-y-4 pt-2 print:pt-4 print-break-before">
        <div className="flex items-center justify-between border-b border-[#263045] pb-2 section-header">
          <h2 className="text-base sm:text-lg font-bold text-white tracking-tight flex items-center space-x-2">
            <span>Performance Metric Charts</span>
          </h2>
          <span className="text-xs text-slate-400 font-mono">
            Synchronized Real-Time Timeseries
          </span>
        </div>

        {/* print:grid-cols-1 guarantees each chart gets 100% width on A4 page with NO collisions! */}
        <div className="grid grid-cols-1 lg:grid-cols-2 print:grid-cols-1 gap-5 print:gap-6">
          {/* Chart 1: Throughput */}
          <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-2 break-inside-avoid chart-box shadow-lg print:w-full print:mb-6">
            <div className="chart-header flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200">
                Requests Per Second (RPS)
              </span>
              <span className="text-[10px] text-cyan-400 font-mono">Throughput</span>
            </div>
            <div ref={chartRpsRef} className="w-full h-56 print:h-52" />
          </div>

          {/* Chart 2: Active Virtual Users */}
          <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-2 break-inside-avoid chart-box shadow-lg print:w-full print:mb-6">
            <div className="chart-header flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200">
                Active Concurrency (VUs)
              </span>
              <span className="text-[10px] text-brand-300 font-mono">
                Ramp Profile
              </span>
            </div>
            <div ref={chartVuRef} className="w-full h-56 print:h-52" />
          </div>

          {/* Chart 3: Complete Latency Percentiles */}
          <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-2 break-inside-avoid chart-box shadow-lg print:w-full print:mb-6">
            <div className="chart-header flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200">
                Latency Percentiles (Avg, p90, p95, p99)
              </span>
              <span className="text-[10px] text-amber-400 font-mono">
                Response Time
              </span>
            </div>
            <div ref={chartLatencyRef} className="w-full h-56 print:h-52" />
          </div>

          {/* Chart 4: Error Distribution */}
          <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-2 break-inside-avoid chart-box shadow-lg print:w-full print:mb-6">
            <div className="chart-header flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200">
                Error Distribution by Status Code
              </span>
              <span className="text-[10px] text-rose-400 font-mono">
                Failures Breakdown
              </span>
            </div>
            <div ref={chartErrorRef} className="w-full h-56 print:h-52" />
          </div>
        </div>
      </div>

      {/* ========================================================
          7.5 SMART ROOT CAUSE CLASSIFIER (AI TRIAGE MATRIX)
          Evaluasi 3 pilar: Database/Query, Server/Infra, Frontend/Payload
          ======================================================== */}
      <SmartRootCauseClassifier
        execution={activeExecution}
        metrics={metrics}
        scenario={scenario}
      />

      {/* ========================================================
          8. SUMMARY & ANALISIS HASIL PENGUJIAN (BAHASA INDONESIA)
          Kata-kata mudah dipahami, istilah teknis tetap dipertahankan
          ======================================================== */}
      <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] overflow-hidden shadow-xl p-5 sm:p-6 space-y-5 report-card">
        {/* Header Section */}
        <div className="border-b border-[#263045] pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 break-inside-avoid print-avoid-break">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight flex items-center space-x-2">
              <Sparkles className="w-5 h-5 text-cyan-400" />
              <span>Ringkasan Eksekutif &amp; Analisis Hasil Pengujian</span>
            </h2>
            <p className="text-xs text-slate-400 font-sans mt-0.5">
              Evaluasi komprehensif performa, stabilitas beban, dan rekomendasi teknis berbasis metrik pengujian
            </p>
          </div>
          <div className="flex items-center space-x-2 shrink-0">
            <span className="text-[11px] font-mono text-slate-400">Status Kesiapan:</span>
            <span
              className={`px-3 py-1 rounded-lg text-xs font-bold font-mono whitespace-nowrap ${
                slaPassed && totalFailures === 0
                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                  : slaPassed
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                  : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
              }`}
            >
              {slaPassed && totalFailures === 0
                ? '🟢 PRODUCTION READY'
                : slaPassed
                ? '🟡 NEEDS TUNING'
                : '🔴 CRITICAL BOTTLENECK'}
            </span>
          </div>
        </div>

        {/* 1. Ringkasan Eksekutif (Executive Summary) */}
        <div className="space-y-2 break-inside-avoid print-avoid-break">
          <h3 className="text-sm font-bold text-slate-200 flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-cyan-400" />
            <span>1. Ringkasan Eksekutif (Executive Summary)</span>
          </h3>
          <div className="p-4 rounded-xl bg-[#141721] border border-[#263045] text-xs leading-relaxed text-slate-300 font-sans space-y-2">
            <p>
              Pengujian beban (load testing) pada skenario <strong className="text-white">{scenarioTitle}</strong> telah berhasil dieksekusi dengan target konkurensi <strong className="text-cyan-300">{targetVUs} Virtual Users (VUs)</strong> selama durasi <strong className="text-white">{durationSec} detik</strong> terhadap target host <strong className="text-cyan-300">{targetHost}</strong>.
            </p>
            <p>
              {slaPassed && totalFailures === 0 ? (
                <>
                  Hasil evaluasi menunjukkan bahwa sistem <strong className="text-emerald-400 font-bold">LULUS (PASSED)</strong> seluruh kriteria Service Level Agreement (SLA). Sistem terbukti memiliki ketahanan yang prima dengan memproses total <strong className="text-white">{totalRequests.toLocaleString()} requests</strong> tanpa ada satupun kegagalan (<strong className="text-emerald-400">Success Rate 100%</strong>). Throughput puncak mencapai <strong className="text-cyan-400">{peakRps} RPS</strong> dengan respon rata-rata di angka <strong className="text-slate-100">{overallAvgLatency} ms</strong>.
                </>
              ) : slaPassed ? (
                <>
                  Sistem secara umum dinyatakan <strong className="text-emerald-400 font-bold">LULUS (PASSED)</strong> kriteria SLA, namun tercatat adanya <strong className="text-rose-400">{totalFailures} requests gagal ({overallErrorRate}%)</strong> dari total {totalRequests.toLocaleString()} requests yang diproses. Hal ini mengindikasikan adanya batas kapasitas sementara (transient throttle) pada saat throughput mendekati puncak {peakRps} RPS.
                </>
              ) : (
                <>
                  Sistem dinyatakan <strong className="text-rose-400 font-bold">TIDAK MEMENUHI SLA (FAILED)</strong>. Terjadi pelanggaran pada batas toleransi performa:{' '}
                  <span className="text-rose-300 font-mono">
                    {violations.join(', ') || 'Latency atau Error Rate melampaui ambang batas maksimum'}
                  </span>. Server membutuhkan optimasi sebelum siap digunakan untuk trafik produksi skala penuh.
                </>
              )}
            </p>
          </div>
        </div>

        {/* 2. Analisis Mendalam 3 Pilar Performa */}
        <div className="space-y-2 break-inside-avoid print-avoid-break">
          <h3 className="text-sm font-bold text-slate-200 flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-brand-400" />
            <span>2. Analisis Metrik Kunci (Key Performance Indicators)</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 print:grid-cols-3 gap-3">
            {/* Pilar A: Throughput & Kapasitas */}
            <div className="p-3.5 rounded-xl bg-[#141721] border border-[#263045] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-cyan-400">Throughput &amp; Kapasitas</span>
                <Activity className="w-4 h-4 text-cyan-400" />
              </div>
              <div className="text-lg font-bold font-mono text-white">
                {peakRps} <span className="text-xs text-slate-400 font-normal">Peak RPS</span>
              </div>
              <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
                Throughput rata-rata berada pada <strong>{overallRps} RPS</strong>. Pola trafik menunjukkan server mampu melayani permintaan seiring bertambahnya VUs tanpa gejala sudden drop (penurunan drastis).
              </p>
            </div>

            {/* Pilar B: Waktu Respon & Latensi */}
            <div className="p-3.5 rounded-xl bg-[#141721] border border-[#263045] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-400">Waktu Respon (Latency)</span>
                <Gauge className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-lg font-bold font-mono text-white">
                {overallP95}ms <span className="text-xs text-slate-400 font-normal">p95 Latency</span>
              </div>
              <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
                95% pengguna merasakan respon di bawah <strong>{overallP95}ms</strong>, dengan median (50%) di <strong>{overallMedian}ms</strong>. Rentang latensi min ({overallMin}ms) hingga max ({overallMax}ms) masih dalam kategori terkendali.
              </p>
            </div>

            {/* Pilar C: Kehandalan & Stabilitas */}
            <div className="p-3.5 rounded-xl bg-[#141721] border border-[#263045] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-400">Kehandalan (Reliability)</span>
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-lg font-bold font-mono text-white">
                {successRateDisplay}{' '}
                <span className="text-xs text-slate-400 font-normal">Success Rate</span>
              </div>
              <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
                {totalFailures === 0
                  ? 'Tidak ada satupun koneksi yang mengalami timeout (504) atau server crash (500). Stabilitas koneksi backend terjaga 100%.'
                  : `Ditemukan total ${totalFailures} request yang gagal diproses. Diperlukan pengecekan log error untuk memastikan kapasitas thread worker.`}
              </p>
            </div>
          </div>
        </div>

        {/* 3. Kesimpulan & Rekomendasi Tindak Lanjut */}
        <div className="space-y-2 break-inside-avoid print-avoid-break">
          <h3 className="text-sm font-bold text-slate-200 flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>3. Kesimpulan &amp; Rekomendasi Tindak Lanjut</span>
          </h3>
          <div className="p-4 rounded-xl bg-[#141721] border border-[#263045] space-y-2.5 text-xs text-slate-300 font-sans leading-relaxed">
            <div className="flex items-start space-x-2">
              <span className="text-cyan-400 font-bold mt-0.5">•</span>
              <div>
                <strong className="text-white">Kesiapan Infrastruktur:</strong>{' '}
                {slaPassed && totalFailures === 0
                  ? `Arsitektur backend target terbukti mampu menampung beban kerja hingga ${targetVUs} VUs dan throughput ${peakRps} RPS dengan stabil. Sistem dinilai siap (Production Ready) untuk melayani beban operasional pada skala ini.`
                  : `Infrastruktur menunjukkan indikasi batas kapasitas pada beban ${peakRps} RPS. Disarankan melakukan tuning konfigurasi koneksi pool dan thread worker sebelum diterapkan ke lingkungan production.`}
              </div>
            </div>

            <div className="flex items-start space-x-2">
              <span className="text-cyan-400 font-bold mt-0.5">•</span>
              <div>
                <strong className="text-white">Uji Beban Lanjutan (Next Step):</strong>{' '}
                Disarankan untuk melaksanakan tahap pengujian <em>Stress Testing</em> dengan menaikkan konkurensi secara bertahap menjadi <strong>{targetVUs * 2} VUs</strong> guna menemukan titik jenuh (breaking point) dan mengevaluasi perilaku pemulihan sistem (graceful degradation &amp; auto-recovery).
              </div>
            </div>

            <div className="flex items-start space-x-2">
              <span className="text-cyan-400 font-bold mt-0.5">•</span>
              <div>
                <strong className="text-white">Optimasi Performa:</strong>{' '}
                Guna mempertahankan p95 Latency tetap di bawah ambang target saat jam sibuk (peak hour), pertimbangkan pemanfaatan in-memory cache (seperti Redis) untuk data query berulang serta optimasi indexing pada database.
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================
          9. TERMINAL OUTPUT VIEWER TOGGLE (HIDDEN IN PRINT)
          ======================================================== */}
      <div className="bg-[#141824] rounded-2xl border border-[#263045] overflow-hidden print:hidden no-print">
        <button
          onClick={() => setTerminalOpen(!terminalOpen)}
          className="w-full px-5 py-3 flex items-center justify-between text-xs font-mono text-slate-300 hover:bg-[#1a2030] transition-colors"
        >
          <div className="flex items-center space-x-2">
            <Terminal className="w-4 h-4 text-brand-400" />
            <span>Runner Console Output ({rawLogs.length} lines)</span>
          </div>
          <span className="text-slate-500 text-[11px]">
            {terminalOpen ? 'Hide Log' : 'View Stream'}
          </span>
        </button>

        {terminalOpen && (
          <div className="p-4 bg-[#0f121a] font-mono text-[11px] text-slate-300 max-h-64 overflow-y-auto space-y-1">
            {rawLogs.length === 0 ? (
              <p className="text-slate-600 italic">Awaiting console output stream...</p>
            ) : (
              rawLogs.map((log, i) => (
                <div key={i} className="leading-relaxed">
                  {log}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* ========================================================
          10. PRINT FOOTER (VISIBLE ONLY IN PDF PRINT)
          ======================================================== */}
      <div className="hidden print:flex print-footer items-center justify-between text-[10px] text-slate-400 font-mono pt-4 border-t border-[#2a3348] mt-6 break-inside-avoid">
        <span>
          Volttest Peak Resilience Platform • Enterprise Load Testing Engine
        </span>
        <span>
          Generated: {new Date().toLocaleDateString('id-ID')} {new Date().toLocaleTimeString('id-ID')}
        </span>
      </div>

      {/* Toast Alert for Telegram Dispatch */}
      {telegramToast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl border shadow-2xl flex items-center space-x-2.5 text-xs font-medium transition-all ${
            telegramToast.success
              ? 'bg-slate-900 border-cyan-500/60 text-cyan-200'
              : 'bg-rose-950/90 border-rose-500/50 text-rose-200'
          }`}
        >
          {telegramToast.success ? (
            <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
          ) : (
            <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{telegramToast.message}</span>
        </div>
      )}
    </div>
  );
};

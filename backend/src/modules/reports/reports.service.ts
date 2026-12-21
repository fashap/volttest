import { Injectable, NotFoundException } from '@nestjs/common';
import { RunnerService } from '../runner/runner.service';
import { ScenarioService } from '../scenario/scenario.service';
import {
  IncidentFlagType,
  IncidentQueueItem,
  MetricSnapshot,
  ReportLogSampleEvidence,
  ReportTimelineCheckpoint,
  RequestLogSample,
  TechnicalDiagnosticReport,
  TestExecution,
  TestScenario,
} from '../../common/types';

@Injectable()
export class ReportsService {
  constructor(
    private readonly runnerService: RunnerService,
    private readonly scenarioService: ScenarioService,
  ) {}

  private getExecutionOrThrow(executionId: string): TestExecution {
    const exec =
      this.runnerService.getExecutionById(executionId) ||
      this.runnerService.getActiveExecution(executionId);
    if (!exec) {
      throw new NotFoundException(`Execution with ID ${executionId} not found`);
    }
    return exec;
  }

  private resolveTargetInfo(exec: TestExecution, scenario: TestScenario | null): {
    targetHost: string;
    targetEndpoint: string;
  } {
    const nonSetupStep =
      scenario?.steps?.find((s) => !s.isSetupStep) || scenario?.steps?.[0];
    const logCandidate =
      exec.logs?.find((l) => !this.isAuthLikeStep(l.stepName, l.url)) || exec.logs?.[0];

    const rawUrl = logCandidate?.url || nonSetupStep?.url || '';
    const method = logCandidate?.method || nonSetupStep?.method || 'GET';

    if (!rawUrl) {
      return {
        targetHost: 'unknown-host',
        targetEndpoint: `${method} /`,
      };
    }

    try {
      const parsed = new URL(rawUrl);
      return {
        targetHost: parsed.host,
        targetEndpoint: `${method} ${parsed.pathname}${parsed.search}`,
      };
    } catch {
      return {
        targetHost: rawUrl,
        targetEndpoint: `${method} ${rawUrl}`,
      };
    }
  }

  private isAuthLikeStep(stepName?: string, url?: string): boolean {
    const combined = `${stepName || ''} ${url || ''}`.toLowerCase();
    return (
      combined.includes('login') ||
      combined.includes('/auth') ||
      combined.includes('setup') ||
      combined.includes('token')
    );
  }

  private evaluateExecutionFlags(
    exec: TestExecution,
    scenario: TestScenario | null,
    minExpectedRps = 0,
  ): {
    flags: IncidentFlagType[];
    severity: 'critical' | 'warning' | 'healthy';
    healthScore: number;
    slaTargets: {
      maxAvgLatencyMs: number;
      maxP95LatencyMs: number;
      maxErrorRatePct: number;
      minExpectedRps: number;
    };
  } {
    const maxAvgLatencyMs = scenario?.sla?.maxAvgLatencyMs ?? 1000;
    const maxP95LatencyMs = scenario?.sla?.maxP95LatencyMs ?? 1500;
    const maxErrorRatePct = scenario?.sla?.maxErrorRatePct ?? 2.0;

    const flags: IncidentFlagType[] = [];
    if (exec.p95LatencyMs > maxP95LatencyMs) flags.push('HIGH_P95');
    if (exec.avgLatencyMs > maxAvgLatencyMs) flags.push('HIGH_AVG');
    if (minExpectedRps > 0 && exec.targetVUs >= 20 && exec.peakRps > 0 && exec.peakRps < minExpectedRps) {
      flags.push('LOW_RPS');
    }
    if (exec.errorRatePct > maxErrorRatePct || exec.errorRatePct >= 0.1 && (exec.errorRatePct > 0 && exec.p95LatencyMs > maxP95LatencyMs)) {
      if (!flags.includes('HIGH_ERROR') && exec.errorRatePct > 0) {
        flags.push('HIGH_ERROR');
      }
    }
    if (exec.errorRatePct > maxErrorRatePct && !flags.includes('HIGH_ERROR')) {
      flags.push('HIGH_ERROR');
    }
    if (exec.status === 'aborted' || exec.status === 'failed') {
      flags.push('ABORTED');
    }
    if (!exec.slaPassed || (exec.slaViolations && exec.slaViolations.length > 0)) {
      flags.push('SLA_FAILED');
    }

    let score = 100;
    score -= Math.min(45, exec.errorRatePct * 6);
    if (exec.p95LatencyMs > maxP95LatencyMs * 3) score -= 35;
    else if (exec.p95LatencyMs > maxP95LatencyMs) score -= 22;
    else if (exec.avgLatencyMs > maxAvgLatencyMs) score -= 12;

    if (flags.includes('LOW_RPS')) score -= 20;
    if (flags.includes('SLA_FAILED')) score -= 10;
    if (flags.includes('ABORTED') && flags.length > 1) score -= 8;

    const healthScore = Math.max(10, Math.min(100, Math.round(score)));

    let severity: 'critical' | 'warning' | 'healthy' = 'healthy';
    if (
      flags.includes('HIGH_P95') ||
      flags.includes('HIGH_ERROR') ||
      (flags.includes('LOW_RPS') && flags.includes('SLA_FAILED')) ||
      healthScore < 60
    ) {
      severity = 'critical';
    } else if (flags.length > 0 || healthScore < 85) {
      severity = 'warning';
    }

    return {
      flags,
      severity,
      healthScore,
      slaTargets: {
        maxAvgLatencyMs,
        maxP95LatencyMs,
        maxErrorRatePct,
        minExpectedRps,
      },
    };
  }

  listIncidents(minRpsThreshold = 0): IncidentQueueItem[] {
    const history = this.runnerService.getExecutionHistory();
    const active = this.runnerService.getActiveExecution();
    const allExecs: TestExecution[] = active
      ? [active, ...history.filter((h) => h.id !== active.id)]
      : [...history];

    return allExecs.map((exec) => {
      const scenario = this.scenarioService.getById(exec.scenarioId);
      const evaluated = this.evaluateExecutionFlags(exec, scenario, minRpsThreshold);
      const { targetEndpoint } = this.resolveTargetInfo(exec, scenario);
      const durationSec = Math.max(
        1,
        exec.durationSec || exec.metricsHistory?.[exec.metricsHistory.length - 1]?.elapsedSec || 1,
      );

      return {
        executionId: exec.id,
        scenarioId: exec.scenarioId,
        scenarioName: exec.scenarioName,
        engine: exec.engine,
        runnerMode: exec.runnerMode,
        status: exec.status,
        startedAt: exec.startedAt,
        endedAt: exec.endedAt,
        durationSec,
        targetVUs: exec.targetVUs,
        totalRequests: exec.totalRequests,
        peakRps: exec.peakRps,
        avgLatencyMs: exec.avgLatencyMs,
        p95LatencyMs: exec.p95LatencyMs,
        errorRatePct: exec.errorRatePct,
        slaPassed: exec.slaPassed,
        slaViolations: exec.slaViolations || [],
        flags: evaluated.flags,
        severity: evaluated.severity,
        healthScore: evaluated.healthScore,
        targetEndpoint,
      };
    });
  }

  analyzeExecution(
    executionId: string,
    options?: {
      baselineId?: string;
      qaNotes?: string;
      minRps?: number;
      serverVcpu?: number;
      serverRamGb?: number;
      envName?: string;
    },
  ): TechnicalDiagnosticReport {
    const exec = this.getExecutionOrThrow(executionId);
    const scenario = this.scenarioService.getById(exec.scenarioId);
    const minExpectedRps = options?.minRps ?? 0;
    const evaluated = this.evaluateExecutionFlags(exec, scenario, minExpectedRps);
    const { targetHost, targetEndpoint } = this.resolveTargetInfo(exec, scenario);

    const metrics = exec.metricsHistory || [];
    const logs = exec.logs || [];

    const nonZeroAvgLatencies = metrics
      .map((m) => m.latency?.avg || 0)
      .filter((v) => v > 0);
    const nonZeroMaxLatencies = metrics
      .map((m) => m.latency?.max || m.latency?.p95 || 0)
      .filter((v) => v > 0);
    const nonZeroMinLatencies = metrics
      .map((m) => m.latency?.min || 0)
      .filter((v) => v > 0);

    const maxLatencyMs =
      nonZeroMaxLatencies.length > 0
        ? Math.max(...nonZeroMaxLatencies)
        : exec.p95LatencyMs;
    const minLatencyMs =
      nonZeroMinLatencies.length > 0
        ? Math.min(...nonZeroMinLatencies)
        : nonZeroAvgLatencies.length > 0
          ? Math.min(...nonZeroAvgLatencies)
          : exec.avgLatencyMs;

    const durationSec = Math.max(
      1,
      exec.durationSec || metrics[metrics.length - 1]?.elapsedSec || 1,
    );
    const avgRps = Number((exec.totalRequests / durationSec).toFixed(2));

    // Clean metrics for regression (exclude T+01s targetVUs placeholder artifact if present)
    const validRegressionPoints = metrics.filter((m, idx) => {
      if (idx === 0 && metrics.length > 2 && m.vus >= exec.targetVUs * 0.8 && metrics[1].vus < m.vus * 0.5) {
        return false;
      }
      return m.vus > 0 && (m.latency?.p95 || m.latency?.avg || 0) > 0;
    });

    const slopeMsPerVu = this.computeLinearSlope(validRegressionPoints);

    // RPS Ceiling calculation across non-zero RPS snapshots
    const rpsValues = validRegressionPoints.map((m) => m.rps).filter((r) => r > 0);
    const minRpsObs = rpsValues.length > 0 ? Math.min(...rpsValues) : 0;
    const maxRpsObs = rpsValues.length > 0 ? Math.max(...rpsValues) : exec.peakRps;

    // Knee-point detection: first point after warmup where p95 > slaTarget
    const kneeSnapshot = validRegressionPoints.find(
      (m) => (m.latency?.p95 || m.latency?.avg || 0) > evaluated.slaTargets.maxP95LatencyMs,
    );
    const firstErrorSnapshot = metrics.find((m) => (m.errors?.total || 0) > 0);

    // Pattern classification
    let pattern: TechnicalDiagnosticReport['queueingAnalysis']['pattern'] = 'healthy';
    let patternLabel = 'Skalabilitas Stabil';

    if (exec.errorRatePct >= 25) {
      pattern = 'error_collapse';
      patternLabel = 'Kegagalan Massal / Auth / Service Collapse';
    } else if (
      evaluated.flags.includes('LOW_RPS') &&
      slopeMsPerVu > 25 &&
      exec.p95LatencyMs > evaluated.slaTargets.maxP95LatencyMs
    ) {
      pattern = 'linear_queueing';
      patternLabel = 'Linear Queueing & Plafon Throughput Keras (Little’s Law)';
    } else if (evaluated.flags.includes('LOW_RPS') && exec.p95LatencyMs > evaluated.slaTargets.maxP95LatencyMs) {
      pattern = 'throughput_ceiling';
      patternLabel = 'Throughput Saturation / Plafon RPS Rendah';
    } else if (slopeMsPerVu > 20 || exec.p95LatencyMs > evaluated.slaTargets.maxP95LatencyMs) {
      pattern = 'linear_queueing';
      patternLabel = 'Degradasi Antrean Saat Concurrency Naik';
    }

    const summaryText = this.buildQueueingSummaryText({
      pattern,
      slopeMsPerVu,
      minRpsObs,
      maxRpsObs,
      kneeSnapshot,
      firstErrorSnapshot,
      slaP95: evaluated.slaTargets.maxP95LatencyMs,
      maxLatencyMs,
    });

    // Error breakdown
    const errorBreakdown: Record<string, number> = {};
    metrics.forEach((m) => {
      if (m.errors?.breakdown) {
        Object.entries(m.errors.breakdown).forEach(([k, v]) => {
          errorBreakdown[k] = (errorBreakdown[k] || 0) + v;
        });
      }
    });

    // Evidence extraction from logs
    const evidence = this.extractLogEvidence(logs, errorBreakdown, targetEndpoint);
    const stepIsolation = this.computeStepIsolation(logs, scenario);
    const timelineSamples = this.buildTimelineSamples(
      metrics,
      evaluated.slaTargets.maxP95LatencyMs,
      exec.peakRps,
      exec.targetVUs,
    );

    const chartPoints = metrics
      .filter((m, idx) => {
        if (idx === 0 && metrics.length > 2 && m.vus >= exec.targetVUs * 0.8 && metrics[1].vus < m.vus * 0.5) {
          return false;
        }
        // Skip idle 1s buckets where 0 requests completed so latency curve doesn't artificially dip to 0ms
        if (m.rps === 0 && (m.latency?.p95 || 0) === 0 && (m.latency?.avg || 0) === 0) {
          return false;
        }
        return true;
      })
      .map((m) => ({
        elapsed: m.elapsed,
        elapsedSec: m.elapsedSec,
        vus: m.vus,
        rps: m.rps,
        avgMs: Math.round(m.latency?.avg || 0),
        p95Ms: Math.round(m.latency?.p95 || m.latency?.avg || 0),
        errorCount: m.errors?.total || 0,
      }));

    // Baseline comparison if baselineId provided
    let baselineComparison: TechnicalDiagnosticReport['baselineComparison'];
    if (options?.baselineId && options.baselineId !== exec.id) {
      const baseExec =
        this.runnerService.getExecutionById(options.baselineId) ||
        this.runnerService.getActiveExecution(options.baselineId);
      if (baseExec) {
        const latencyDeltaPct =
          baseExec.p95LatencyMs > 0
            ? Number((((exec.p95LatencyMs - baseExec.p95LatencyMs) / baseExec.p95LatencyMs) * 100).toFixed(1))
            : 0;
        const rpsDeltaPct =
          baseExec.peakRps > 0
            ? Number((((exec.peakRps - baseExec.peakRps) / baseExec.peakRps) * 100).toFixed(1))
            : 0;

        const isBaselineFastSimulated =
          baseExec.peakRps > 500 && exec.peakRps < 30 && baseExec.totalRequests > 10000;
        const summaryNote = isBaselineFastSimulated
          ? `Baseline mencatat ${baseExec.peakRps} RPS & P95 ${baseExec.p95LatencyMs} ms, sedangkan run saat ini tertahan di ${exec.peakRps} RPS & P95 ${exec.p95LatencyMs} ms (indikasi baseline berasal dari simulasi/lingkungan berbeda atau regresi ekstrem).`
          : `Dibandingkan run baseline (${baseExec.scenarioName}), P95 berubah ${latencyDeltaPct >= 0 ? '+' : ''}${latencyDeltaPct}% dan Peak RPS berubah ${rpsDeltaPct >= 0 ? '+' : ''}${rpsDeltaPct}%.`;

        baselineComparison = {
          executionId: baseExec.id,
          scenarioName: baseExec.scenarioName,
          startedAt: baseExec.startedAt,
          status: baseExec.status,
          targetVUs: baseExec.targetVUs,
          totalRequests: baseExec.totalRequests,
          peakRps: baseExec.peakRps,
          avgLatencyMs: baseExec.avgLatencyMs,
          p95LatencyMs: baseExec.p95LatencyMs,
          errorRatePct: baseExec.errorRatePct,
          latencyDeltaPct,
          rpsDeltaPct,
          summaryNote,
        };
      }
    }

    const { rootCauses, recommendations } = this.buildDiagnosticsAndRecommendations({
      exec,
      targetEndpoint,
      pattern,
      slopeMsPerVu,
      minRpsObs,
      maxRpsObs,
      kneeSnapshot,
      firstErrorSnapshot,
      maxLatencyMs,
      evidence,
      stepIsolation,
      slaTargets: evaluated.slaTargets,
    });

    // Target Server Spec & Calibrated Capacity Note
    let targetServerSpec: TechnicalDiagnosticReport['targetServerSpec'];
    if (options?.serverVcpu && options.serverVcpu > 0 && options?.serverRamGb && options.serverRamGb > 0) {
      const vcpu = Number(options.serverVcpu);
      const ramGb = Number(options.serverRamGb);
      const environment = (options.envName || 'Staging').trim() || 'Staging';
      let recommendedSafeVUs = 100;
      let calibratedVUsSteps = '10 → 25 → 50 → 100 VUs (spike 200 VUs pasca-cache)';

      if (vcpu > 4 || ramGb >= 16) {
        recommendedSafeVUs = 500;
        calibratedVUsSteps = '50 → 100 → 250 → 500 VUs';
      } else if (vcpu > 2 || ramGb >= 8) {
        recommendedSafeVUs = 250;
        calibratedVUsSteps = '25 → 50 → 125 → 250 VUs';
      }

      const kneeVUs = kneeSnapshot?.vus ?? null;
      let capacityNote = '';
      if (exec.targetVUs > recommendedSafeVUs && kneeVUs !== null && kneeVUs <= recommendedSafeVUs * 0.5) {
        capacityNote = `Server ${environment} berspesifikasi ${vcpu} vCPU / ${ramGb} GB RAM. Beban target ${exec.targetVUs} VUs melebihi kapasitas optimal uncached spek ini, namun SLA sudah jebol sangat dini di ${kneeVUs} VUs (jauh di bawah batas wajar ${recommendedSafeVUs} VUs), membuktikan bottleneck utama ada di query/caching — bukan hanya ukuran server.`;
      } else if (exec.targetVUs > recommendedSafeVUs) {
        capacityNote = `Server ${environment} berspesifikasi ${vcpu} vCPU / ${ramGb} GB RAM. Beban uji ${exec.targetVUs} VUs melampaui batas wajar concurrency uncached (~${recommendedSafeVUs} VUs) untuk spek ini; target uji ulang dikalibrasi menjadi ${calibratedVUsSteps}.`;
      } else {
        capacityNote = `Server ${environment} berspesifikasi ${vcpu} vCPU / ${ramGb} GB RAM — beban uji ${exec.targetVUs} VUs masih berada dalam rentang kapasitas wajar untuk spek ini (batas rekomendasi ≤ ${recommendedSafeVUs} VUs).`;
      }

      targetServerSpec = {
        environment,
        vcpu,
        ramGb,
        recommendedSafeVUs,
        calibratedVUsSteps,
        capacityNote,
      };
    }

    return {
      execution: {
        id: exec.id,
        scenarioId: exec.scenarioId,
        scenarioName: exec.scenarioName,
        engine: exec.engine,
        runnerMode: exec.runnerMode,
        status: exec.status,
        startedAt: exec.startedAt,
        endedAt: exec.endedAt,
        durationSec,
        targetVUs: exec.targetVUs,
        totalRequests: exec.totalRequests,
        peakRps: exec.peakRps,
        avgRps,
        avgLatencyMs: exec.avgLatencyMs,
        p95LatencyMs: exec.p95LatencyMs,
        maxLatencyMs,
        minLatencyMs,
        errorRatePct: exec.errorRatePct,
        slaPassed: exec.slaPassed,
        slaViolations: exec.slaViolations || [],
        targetHost,
        targetEndpoint,
        flags: evaluated.flags,
        severity: evaluated.severity,
        healthScore: evaluated.healthScore,
      },
      slaTargets: evaluated.slaTargets,
      baselineComparison,
      queueingAnalysis: {
        pattern,
        patternLabel,
        slopeMsPerVu,
        rpsCeilingRange: [minRpsObs, maxRpsObs],
        kneePointVUs: kneeSnapshot ? kneeSnapshot.vus : null,
        kneePointElapsed: kneeSnapshot ? kneeSnapshot.elapsed : null,
        firstErrorVUs: firstErrorSnapshot ? firstErrorSnapshot.vus : null,
        firstErrorElapsed: firstErrorSnapshot ? firstErrorSnapshot.elapsed : null,
        summaryText,
      },
      stepIsolation,
      timelineSamples,
      chartPoints,
      evidence,
      rootCauses,
      recommendations,
      acceptanceCriteria: {
        targetVUsSteps: targetServerSpec?.calibratedVUsSteps || '50 → 100 → 250 → 500 VUs',
        maxP95Ms: evaluated.slaTargets.maxP95LatencyMs,
        maxErrorRatePct: evaluated.slaTargets.maxErrorRatePct,
      },
      targetServerSpec,
      qaNotes: options?.qaNotes?.trim() || undefined,
      generatedAt: new Date().toISOString(),
    };
  }

  private computeLinearSlope(points: MetricSnapshot[]): number {
    if (points.length < 3) return 0;
    const n = points.length;
    let sumX = 0;
    let sumY = 0;
    let sumXY = 0;
    let sumXX = 0;

    points.forEach((p) => {
      const x = p.vus;
      const y = p.latency?.p95 || p.latency?.avg || 0;
      sumX += x;
      sumY += y;
      sumXY += x * y;
      sumXX += x * x;
    });

    const denom = n * sumXX - sumX * sumX;
    if (denom === 0) return 0;
    return Math.max(0, Math.round((n * sumXY - sumX * sumY) / denom));
  }

  private buildQueueingSummaryText(params: {
    pattern: TechnicalDiagnosticReport['queueingAnalysis']['pattern'];
    slopeMsPerVu: number;
    minRpsObs: number;
    maxRpsObs: number;
    kneeSnapshot?: MetricSnapshot;
    firstErrorSnapshot?: MetricSnapshot;
    slaP95: number;
    maxLatencyMs: number;
  }): string {
    const { pattern, slopeMsPerVu, minRpsObs, maxRpsObs, kneeSnapshot, firstErrorSnapshot, slaP95, maxLatencyMs } = params;
    const parts: string[] = [];

    if (pattern === 'error_collapse') {
      parts.push('Banyak request langsung gagal sejak awal pengujian, menandakan layanan atau autentikasi bermasalah sebelum beban puncak tercapai.');
    } else if (pattern === 'linear_queueing' || pattern === 'throughput_ceiling') {
      parts.push(
        `Endpoint ini cuma sanggup menyelesaikan sekitar ${minRpsObs}–${maxRpsObs} request per detik (RPS) meskipun jumlah user aktif terus bertambah. Akibatnya request berikutnya harus menunggu di antrean (~+${slopeMsPerVu} ms setiap tambah 1 user) hingga response time mencapai ${maxLatencyMs.toLocaleString()} ms.`,
      );
    } else {
      parts.push(`Throughput tetap stabil di rentang ${minRpsObs}–${maxRpsObs} RPS tanpa penumpukan antrean berarti.`);
    }

    if (kneeSnapshot) {
      parts.push(
        `Batas SLA (${slaP95.toLocaleString()} ms) pertama kali terlampaui pada ${kneeSnapshot.elapsed} saat beban baru mencapai ${kneeSnapshot.vus} VUs.`,
      );
    }
    if (firstErrorSnapshot) {
      parts.push(
        `Error/timeout pertama muncul pada ${firstErrorSnapshot.elapsed} di ${firstErrorSnapshot.vus} VUs.`,
      );
    }
    return parts.join(' ');
  }

  private extractLogEvidence(
    logs: RequestLogSample[],
    errorBreakdown: Record<string, number>,
    targetEndpoint: string,
  ): TechnicalDiagnosticReport['evidence'] {
    const successLogs = logs.filter((l) => !l.isError && l.statusCode >= 200 && l.statusCode < 400);
    const errorLogs = logs.filter((l) => l.isError || l.statusCode >= 400 || l.statusCode === 0);

    const slowestSuccess =
      successLogs.length > 0
        ? [...successLogs].sort((a, b) => b.durationMs - a.durationMs)[0]
        : undefined;
    const firstError = errorLogs[0];

    const toEvidence = (l: RequestLogSample): ReportLogSampleEvidence => {
      const rawBody = l.responseBody || '';
      const bodySnippet =
        rawBody.length > 850 ? `${rawBody.slice(0, 850)}\n... [truncated, total ${rawBody.length} chars]` : rawBody;
      return {
        stepName: l.stepName,
        method: l.method,
        url: l.url,
        statusCode: l.statusCode,
        durationMs: Math.round(l.durationMs),
        timestamp: l.timestamp,
        headers: l.responseHeaders || {},
        bodySnippet: bodySnippet || undefined,
        bodyLength: rawBody.length || undefined,
        errorMessage: l.errorMessage,
      };
    };

    const headerInsights: string[] = [];
    let cacheStatus = 'NOT_DETECTED';

    const refHeaders = slowestSuccess?.responseHeaders || logs[0]?.responseHeaders || {};
    const normalizedHeaders: Record<string, string> = {};
    Object.entries(refHeaders).forEach(([k, v]) => {
      normalizedHeaders[k.toLowerCase()] = String(v);
    });

    if (normalizedHeaders['cf-cache-status']) {
      cacheStatus = normalizedHeaders['cf-cache-status'].toUpperCase();
      if (cacheStatus === 'DYNAMIC' || cacheStatus === 'BYPASS') {
        headerInsights.push(
          `Header Cf-Cache-Status: ${cacheStatus} — Edge CDN meneruskan 100% request langsung ke origin server tanpa caching.`,
        );
      } else {
        headerInsights.push(`Header Cf-Cache-Status: ${cacheStatus}.`);
      }
    } else if (normalizedHeaders['cache-control']) {
      cacheStatus = normalizedHeaders['cache-control'];
      if (cacheStatus.includes('no-store') || cacheStatus.includes('no-cache')) {
        headerInsights.push(`Cache-Control: ${cacheStatus} menonaktifkan caching respons.`);
      }
    } else if (targetEndpoint.startsWith('GET')) {
      cacheStatus = 'NO_CACHE_HEADER';
      headerInsights.push('Tidak ditemukan header caching (Cache-Control / CDN cache) pada endpoint GET.');
    }

    if (slowestSuccess?.responseBody && slowestSuccess.responseBody.length > 900) {
      headerInsights.push(
        `Ukuran payload respons cukup besar (${slowestSuccess.responseBody.length.toLocaleString()} bytes) dan berpotensi memuat beberapa blok agregasi sekaligus.`,
      );
    }

    // Check auth vs feature separation in logs
    const authLogs = successLogs.filter((l) => this.isAuthLikeStep(l.stepName, l.url));
    const featureLogs = successLogs.filter((l) => !this.isAuthLikeStep(l.stepName, l.url));
    if (authLogs.length > 0 && featureLogs.length > 0) {
      const avgAuth = Math.round(authLogs.reduce((s, l) => s + l.durationMs, 0) / authLogs.length);
      const maxFeat = Math.round(Math.max(...featureLogs.map((l) => l.durationMs)));
      if (avgAuth < 500 && maxFeat > 1500) {
        headerInsights.push(
          `Endpoint Auth/Login sehat (rata-rata ${avgAuth} ms), sehingga pelambatan hingga ${maxFeat.toLocaleString()} ms murni terjadi pada eksekusi endpoint fitur di backend/database.`,
        );
      }
    }

    if (firstError?.errorMessage) {
      const errLower = firstError.errorMessage.toLowerCase();
      if (errLower.includes('wsarecv') || errLower.includes('timeout') || errLower.includes('deadline')) {
        headerInsights.push(
          `Terjadi TCP read timeout pada ${Math.round(firstError.durationMs).toLocaleString()} ms karena koneksi origin gagal merespons tepat waktu.`,
        );
      }
    }

    return {
      slowestSuccessSample: slowestSuccess ? toEvidence(slowestSuccess) : undefined,
      firstErrorSample: firstError ? toEvidence(firstError) : undefined,
      cacheStatus,
      headerInsights,
      errorBreakdown,
    };
  }

  private computeStepIsolation(
    logs: RequestLogSample[],
    scenario: TestScenario | null,
  ): TechnicalDiagnosticReport['stepIsolation'] {
    const groups = new Map<
      string,
      { stepName: string; method: string; url: string; isSetupStep: boolean; durations: number[]; errorCount: number }
    >();

    logs.forEach((l) => {
      const isSetup =
        this.isAuthLikeStep(l.stepName, l.url) ||
        Boolean(scenario?.steps?.find((s) => s.name === l.stepName && s.isSetupStep));
      const key = `${l.method}::${l.stepName}::${l.url}`;
      const existing = groups.get(key) || {
        stepName: l.stepName,
        method: l.method,
        url: l.url,
        isSetupStep: isSetup,
        durations: [],
        errorCount: 0,
      };
      existing.durations.push(l.durationMs);
      if (l.isError || l.statusCode >= 400 || l.statusCode === 0) {
        existing.errorCount += 1;
      }
      groups.set(key, existing);
    });

    return Array.from(groups.values()).map((g) => ({
      stepName: g.stepName,
      method: g.method,
      url: g.url,
      isSetupStep: g.isSetupStep,
      sampleCount: g.durations.length,
      avgMs: Math.round(g.durations.reduce((a, b) => a + b, 0) / Math.max(1, g.durations.length)),
      maxMs: Math.round(Math.max(...g.durations)),
      errorCount: g.errorCount,
    }));
  }

  private buildTimelineSamples(
    metrics: MetricSnapshot[],
    slaP95: number,
    peakRps: number,
    targetVUs: number,
  ): ReportTimelineCheckpoint[] {
    if (metrics.length === 0) return [];

    // Choose up to 12 informative indices
    const chosenIndices = new Set<number>();
    chosenIndices.add(0);
    chosenIndices.add(metrics.length - 1);

    const kneeIdx = metrics.findIndex(
      (m, i) => !(i === 0 && m.vus >= targetVUs * 0.8) && (m.latency?.p95 || m.latency?.avg || 0) > slaP95,
    );
    if (kneeIdx > 0) chosenIndices.add(kneeIdx);

    const peakIdx = metrics.findIndex((m) => m.rps === peakRps && peakRps > 0);
    if (peakIdx >= 0) chosenIndices.add(peakIdx);

    const firstErrIdx = metrics.findIndex((m) => (m.errors?.total || 0) > 0);
    if (firstErrIdx >= 0) chosenIndices.add(firstErrIdx);

    const targetCount = Math.min(12, metrics.length);
    const step = Math.max(1, Math.floor((metrics.length - 1) / (targetCount - 1)));
    for (let i = 0; i < metrics.length && chosenIndices.size < targetCount; i += step) {
      chosenIndices.add(i);
    }

    const sortedIndices = Array.from(chosenIndices).sort((a, b) => a - b);

    return sortedIndices.map((idx) => {
      const m = metrics[idx];
      const p95 = Math.round(m.latency?.p95 || m.latency?.avg || 0);
      const avg = Math.round(m.latency?.avg || 0);
      const err = m.errors?.total || 0;

      let observation = 'Beban normal dalam batas SLA';
      if (idx === 0 && m.vus >= targetVUs * 0.8 && metrics[1]?.vus < m.vus * 0.5) {
        observation = 'Inisialisasi stage / Setup Auth awal';
      } else if (err > 0) {
        observation = `Terdeteksi ${err} request error / timeout`;
      } else if (idx === peakIdx && peakRps > 0 && p95 > slaP95) {
        observation = `Peak RPS (${m.rps} RPS) tercapai dengan latensi ${(p95 / 1000).toFixed(1)}s`;
      } else if (idx === kneeIdx) {
        observation = `Knee-point: mulai menembus batas SLA (${slaP95.toLocaleString()} ms)`;
      } else if (p95 > 10000) {
        observation = `Antrean parah (>${(p95 / 1000).toFixed(1)}s); risiko timeout client`;
      } else if (p95 > slaP95) {
        observation = `Melampaui SLA target (${m.rps} RPS)`;
      }

      return {
        elapsed: m.elapsed,
        elapsedSec: m.elapsedSec,
        vus: m.vus,
        rps: m.rps,
        avgMs: avg,
        minMs: Math.round(m.latency?.min || 0),
        maxMs: Math.round(m.latency?.max || p95),
        p95Ms: p95,
        errorCount: err,
        observation,
      };
    });
  }

  private buildDiagnosticsAndRecommendations(ctx: {
    exec: TestExecution;
    targetEndpoint: string;
    pattern: TechnicalDiagnosticReport['queueingAnalysis']['pattern'];
    slopeMsPerVu: number;
    minRpsObs: number;
    maxRpsObs: number;
    kneeSnapshot?: MetricSnapshot;
    firstErrorSnapshot?: MetricSnapshot;
    maxLatencyMs: number;
    evidence: TechnicalDiagnosticReport['evidence'];
    stepIsolation: TechnicalDiagnosticReport['stepIsolation'];
    slaTargets: TechnicalDiagnosticReport['slaTargets'];
  }): {
    rootCauses: TechnicalDiagnosticReport['rootCauses'];
    recommendations: TechnicalDiagnosticReport['recommendations'];
  } {
    const rootCauses: TechnicalDiagnosticReport['rootCauses'] = [];
    const recommendations: TechnicalDiagnosticReport['recommendations'] = [];
    const isGet = ctx.targetEndpoint.startsWith('GET');
    const hasAuthFailure =
      Boolean(ctx.evidence.errorBreakdown['401']) ||
      Boolean(ctx.evidence.errorBreakdown['403']) ||
      ctx.evidence.firstErrorSample?.statusCode === 401;
    const hasTimeoutOr5xx =
      Boolean(ctx.evidence.firstErrorSample?.errorMessage?.toLowerCase().includes('wsarecv')) ||
      Boolean(ctx.evidence.firstErrorSample?.errorMessage?.toLowerCase().includes('timeout')) ||
      Boolean(ctx.evidence.errorBreakdown['502']) ||
      Boolean(ctx.evidence.errorBreakdown['504']) ||
      Boolean(ctx.evidence.errorBreakdown['0']);

    if (hasAuthFailure && ctx.exec.errorRatePct >= 50) {
      rootCauses.push({
        title: 'Kegagalan Autentikasi / Token Invalid (HTTP 401/403)',
        category: 'auth',
        detail: `Mayoritas request gagal dengan status otorisasi (${ctx.exec.errorRatePct}% error rate). Pastikan konfigurasi environment/staging, token Bearer, atau step Setup Login sesuai dengan host target.`,
      });
      recommendations.push({
        priority: 'P0',
        priorityLabel: 'P0 • Kritis',
        area: 'Validasi Target Environment & Token Auth',
        detail: 'Periksa kesesuaian URL host (staging vs production), header Authorization, serta variable extractor pada Setup Step sebelum memprofil kapasitas backend.',
        expectedImpact: 'Error rate 401/403 turun ke 0% sehingga profiling endpoint fitur akurat.',
      });
    }

    if (ctx.pattern === 'linear_queueing' || ctx.pattern === 'throughput_ceiling') {
      rootCauses.push({
        title: `Antrean Backend/Database Mentok di ${ctx.minRpsObs}–${ctx.maxRpsObs} Request/Detik`,
        category: 'throughput',
        detail: `Server hanya bisa memproses maksimal ~${ctx.maxRpsObs} request/detik pada endpoint ini. Saat banyak user mengakses bersamaan, sisa request menumpuk antre (bertambah ~+${ctx.slopeMsPerVu} ms per user) hingga tembus ${ctx.maxLatencyMs.toLocaleString()} ms — ciri khas query database atau koneksi DB yang sedang penuh.`,
      });
    }

    if (
      isGet &&
      (ctx.evidence.cacheStatus === 'DYNAMIC' ||
        ctx.evidence.cacheStatus === 'BYPASS' ||
        ctx.evidence.cacheStatus === 'NO_CACHE_HEADER')
    ) {
      rootCauses.push({
        title: 'Semua Request Langsung Query Ulang ke Database (Belum Ada Cache)',
        category: 'caching',
        detail: `Header respons mencatat ${ctx.evidence.cacheStatus}, artinya setiap kali halaman dibuka atau di-refresh, backend selalu menembak query berat langsung ke database dari awal tanpa memakai cache (Redis/in-memory).`,
      });
      recommendations.push({
        priority: 'P0',
        priorityLabel: 'P0 • Kritis',
        area: 'Pasang Short-TTL Cache (Redis / Memory Cache)',
        detail: `Simpan hasil ${ctx.targetEndpoint} di Redis selama 30–60 detik (pakai lock/single-flight agar saat cache habis hanya 1 query yang masuk ke DB). User tetap dapat data segar, tapi DB tidak dihantam query berulang.`,
        expectedImpact: 'Response time turun ke < 50–150 ms dan kapasitas naik > 300 RPS.',
      });
    }

    if (ctx.exec.p95LatencyMs > ctx.slaTargets.maxP95LatencyMs) {
      rootCauses.push({
        title: 'Query Database Lambat / Missing Index / Pool Koneksi Penuh',
        category: 'database',
        detail: `P95 Latency tembus ${ctx.exec.p95LatencyMs.toLocaleString()} ms (target SLA < ${ctx.slaTargets.maxP95LatencyMs.toLocaleString()} ms). Ini menandakan query SQL utama membaca tabel terlalu berat (belum ada index yang pas / ada query berulang N+1 dalam loop) atau jumlah koneksi di DB connection pool tidak cukup menampung request bersamaan.`,
      });
      recommendations.push({
        priority: 'P0',
        priorityLabel: 'P0 • Kritis',
        area: 'Optimasi Query SQL & Tambah Index Database',
        detail: 'Jalankan EXPLAIN ANALYZE pada query endpoint ini untuk mengecek bagian mana yang melakukan Full Table Scan, tambahkan composite index di kolom filter/tanggal/relasi, dan rapikan query N+1 agar jadi 1 query efisien.',
        expectedImpact: 'Eksekusi query langsung ke DB turun dari >500 ms menjadi < 100 ms.',
      });
    }

    if (ctx.evidence.slowestSuccessSample?.bodyLength && ctx.evidence.slowestSuccessSample.bodyLength > 800) {
      recommendations.push({
        priority: 'P1',
        priorityLabel: 'P1 • Tinggi',
        area: 'Pisahkan Data Dropdown & Gunakan Tabel Rekap',
        detail: 'Pisahkan query data master yang jarang berubah (seperti daftar area/outlet) dari query hitung laporan, atau siapkan tabel summary/Materialized View agar API tidak menghitung ulang transaksi mentah setiap hit.',
        expectedImpact: 'Mengurangi beban baca database secara signifikan saat data transaksi makin besar.',
      });
    }

    if (hasTimeoutOr5xx || ctx.exec.p95LatencyMs > 5000) {
      rootCauses.push({
        title: 'Koneksi Terputus (Timeout) Karena Terlalu Lama Menunggu Antrean DB',
        category: 'network',
        detail: ctx.firstErrorSnapshot
          ? `Di ${ctx.firstErrorSnapshot.vus} VUs (${ctx.firstErrorSnapshot.elapsed}), request menunggu terlalu lama hingga browser/proxy memutus koneksi.`
          : 'Waktu tunggu yang melewati 5–20 detik berisiko membuat halaman error timeout di sisi user maupun reverse proxy.',
      });
      recommendations.push({
        priority: 'P1',
        priorityLabel: 'P1 • Tinggi',
        area: 'Atur DB Connection Pool & Statement Timeout',
        detail: 'Cek kapasitas DB connection pool & worker backend, lalu pasang query timeout agar 1 query laporan yang lambat tidak menyandera seluruh koneksi database untuk fitur lain.',
        expectedImpact: 'Mencegah error timeout dan menjaga fitur lain tetap responsif.',
      });
    }

    if (recommendations.length === 0) {
      recommendations.push({
        priority: 'P2',
        priorityLabel: 'P2 • Pemantauan',
        area: 'Pertahankan Konfigurasi & Spike Test Berkala',
        detail: 'Performa endpoint berada dalam ambang SLA. Lanjutkan pengujian regresi terjadwal melalui menu Scheduler setiap kali ada deployment baru.',
        expectedImpact: 'Deteksi dini jika terjadi regresi performa sebelum rilis ke produksi.',
      });
    }

    // Ensure at least one P2 governance recommendation if critical findings exist
    if (recommendations.some((r) => r.priority === 'P0') && !recommendations.some((r) => r.priority === 'P2')) {
      recommendations.push({
        priority: 'P2',
        priorityLabel: 'P2 • Menengah',
        area: 'Automated Regression Gate di CI/CD',
        detail: 'Jadwalkan load test otomatis (50–500 VUs) pasca-optimasi untuk memverifikasi perbaikan sebelum deploy ke production.',
        expectedImpact: 'Menjamin SLA P95 < ' + ctx.slaTargets.maxP95LatencyMs + ' ms konsisten terjaga.',
      });
    }

    return { rootCauses, recommendations };
  }
}

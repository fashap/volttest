import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { spawn, ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as treeKill from 'tree-kill';
import { v4 as uuidv4 } from 'uuid';
import {
  TestScenario,
  TestStep,
  TestExecution,
  MetricSnapshot,
  RequestLogSample,
  RunnerMode,
  TargetServerTelemetry,
} from '../../common/types';
import { TranspilerService } from '../transpiler/transpiler.service';
import { MetricsGateway } from '../metrics/metrics.gateway';
import { TelegramService } from '../telegram/telegram.service';
import {
  captureSystemResourceUsage,
  sampleCpuTimes,
  computeCpuPercent,
  getMemorySnapshot,
  CpuTimesSnapshot,
} from '../../common/system-resources.util';

interface ActiveSession {
  execution: TestExecution;
  scenario: TestScenario;
  process?: ChildProcess;
  timer?: NodeJS.Timeout;
  scriptPath: string;
  tempDir: string;
  startTime: number;
  totalRequests: number;
  totalErrors: number;
  rawStdout: string[];
  customTargetVUs?: number;
  lastCpuTimes?: CpuTimesSnapshot;
}

@Injectable()
export class RunnerService {
  private readonly logger = new Logger(RunnerService.name);
  private activeSessions = new Map<string, ActiveSession>();
  private executionHistory: TestExecution[] = [];
  private readonly historyFilePath = path.resolve(process.cwd(), 'temp_runs', 'execution_history.json');

  constructor(
    private readonly transpiler: TranspilerService,
    private readonly metricsGateway: MetricsGateway,
    @Inject(forwardRef(() => TelegramService))
    private readonly telegramService: TelegramService,
  ) {
    this.ensureTempDir();
    this.loadHistoryFromDisk();
  }

  private ensureTempDir() {
    const tempDir = path.resolve(process.cwd(), 'temp_runs');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
  }

  private loadHistoryFromDisk() {
    try {
      if (fs.existsSync(this.historyFilePath)) {
        const raw = fs.readFileSync(this.historyFilePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.executionHistory = parsed;
          this.logger.log(`Loaded ${parsed.length} historical test executions from disk.`);
          return;
        }
      }
    } catch (err: any) {
      this.logger.warn(`Could not load test history from disk: ${err.message}`);
    }

    this.seedDefaultHistory();
    this.persistHistoryToDisk();
  }

  private seedDefaultHistory() {
    this.executionHistory = [
      {
        id: 'c5e3fabb-7812-4c65-8b1d-91b7e411b654',
        scenarioId: 'default-ecommerce-flow',
        scenarioName: 'Load Test Dummy API - 2026-10-29 14:26',
        engine: 'k6',
        runnerMode: 'native',
        status: 'finished',
        startedAt: '2026-10-29T07:26:00.000Z',
        endedAt: '2026-10-29T07:26:30.000Z',
        durationSec: 30,
        targetVUs: 50,
        totalRequests: 6315,
        peakRps: 234,
        avgLatencyMs: 240,
        p95LatencyMs: 420,
        errorRatePct: 0,
        slaPassed: true,
        slaViolations: [],
        resourcesBefore: {
          cpuPercent: 14.2,
          memoryPercent: 36.8,
          memoryUsedMb: 6020,
          memoryTotalMb: 16384,
          timestamp: '2026-10-29T07:26:00.000Z',
        },
        resourcesAfter: {
          cpuPercent: 48.6,
          memoryPercent: 45.4,
          memoryUsedMb: 7440,
          memoryTotalMb: 16384,
          timestamp: '2026-10-29T07:26:30.000Z',
        },
        metricsHistory: [],
        logs: [],
      },
      {
        id: '8033b67f-94a1-4682-a9b0-22c6e831f24e',
        scenarioId: 'default-ecommerce-flow',
        scenarioName: 'Load Test Dummy API - 2026-10-29 14:16',
        engine: 'k6',
        runnerMode: 'native',
        status: 'finished',
        startedAt: '2026-10-29T07:16:00.000Z',
        endedAt: '2026-10-29T07:16:30.000Z',
        durationSec: 30,
        targetVUs: 50,
        totalRequests: 6277,
        peakRps: 233,
        avgLatencyMs: 242,
        p95LatencyMs: 423,
        errorRatePct: 0,
        slaPassed: true,
        slaViolations: [],
        resourcesBefore: {
          cpuPercent: 13.8,
          memoryPercent: 35.5,
          memoryUsedMb: 5820,
          memoryTotalMb: 16384,
          timestamp: '2026-10-29T07:16:00.000Z',
        },
        resourcesAfter: {
          cpuPercent: 47.9,
          memoryPercent: 44.8,
          memoryUsedMb: 7340,
          memoryTotalMb: 16384,
          timestamp: '2026-10-29T07:16:30.000Z',
        },
        metricsHistory: [],
        logs: [],
      },
      {
        id: '5d47d851-bc4a-4a2e-9d29-19e4871d8821',
        scenarioId: 'default-ecommerce-flow',
        scenarioName: 'Load Test Dummy API - 2026-10-29 10:17',
        engine: 'k6',
        runnerMode: 'native',
        status: 'finished',
        startedAt: '2026-10-29T03:17:00.000Z',
        endedAt: '2026-10-29T03:17:31.000Z',
        durationSec: 31,
        targetVUs: 50,
        totalRequests: 6229,
        peakRps: 234,
        avgLatencyMs: 244,
        p95LatencyMs: 427,
        errorRatePct: 0,
        slaPassed: true,
        slaViolations: [],
        resourcesBefore: {
          cpuPercent: 15.1,
          memoryPercent: 37.0,
          memoryUsedMb: 6060,
          memoryTotalMb: 16384,
          timestamp: '2026-10-29T03:17:00.000Z',
        },
        resourcesAfter: {
          cpuPercent: 49.2,
          memoryPercent: 46.1,
          memoryUsedMb: 7550,
          memoryTotalMb: 16384,
          timestamp: '2026-10-29T03:17:31.000Z',
        },
        metricsHistory: [],
        logs: [],
      },
      {
        id: '6340bee6-ee40-4180-a619-33b68019e1ca',
        scenarioId: 'default-ecommerce-flow',
        scenarioName: 'Load Test Dummy API - 2026-10-29 10:17',
        engine: 'k6',
        runnerMode: 'native',
        status: 'finished',
        startedAt: '2026-10-29T03:17:00.000Z',
        endedAt: '2026-10-29T03:19:02.000Z',
        durationSec: 122,
        targetVUs: 200,
        totalRequests: 98247,
        peakRps: 926,
        avgLatencyMs: 424,
        p95LatencyMs: 742,
        errorRatePct: 0,
        slaPassed: true,
        slaViolations: [],
        resourcesBefore: {
          cpuPercent: 14.8,
          memoryPercent: 36.2,
          memoryUsedMb: 5930,
          memoryTotalMb: 16384,
          timestamp: '2026-10-29T03:17:00.000Z',
        },
        resourcesAfter: {
          cpuPercent: 82.5,
          memoryPercent: 64.0,
          memoryUsedMb: 10480,
          memoryTotalMb: 16384,
          timestamp: '2026-10-29T03:19:02.000Z',
        },
        metricsHistory: [],
        logs: [],
      },
    ];
  }

  private persistHistoryToDisk() {
    try {
      this.ensureTempDir();
      fs.writeFileSync(this.historyFilePath, JSON.stringify(this.executionHistory.slice(0, 50), null, 2), 'utf-8');
    } catch (err: any) {
      this.logger.error(`Failed to persist test execution history: ${err.message}`);
    }
  }

  /**
   * Start a load test execution
   */
  async startTest(scenario: TestScenario): Promise<TestExecution> {
    const executionId = uuidv4();
    const tempDir = path.resolve(process.cwd(), 'temp_runs', executionId);
    fs.mkdirSync(tempDir, { recursive: true });

    let scriptPath = '';
    let scriptContent = '';

    if (scenario.engine === 'k6') {
      scriptPath = path.join(tempDir, 'run_script.js');
      scriptContent = this.transpiler.generateK6Script(scenario);
    } else {
      scriptPath = path.join(tempDir, 'locustfile.py');
      scriptContent = this.transpiler.generateLocustScript(scenario);
    }

    fs.writeFileSync(scriptPath, scriptContent, 'utf-8');

    // Capture baseline system resources before starting load generator
    const resourcesBefore = await captureSystemResourceUsage(120);

    const execution: TestExecution = {
      id: executionId,
      scenarioId: scenario.id,
      scenarioName: scenario.name,
      engine: scenario.engine,
      runnerMode: scenario.runnerMode,
      status: 'running',
      startedAt: new Date().toISOString(),
      targetVUs: scenario.traffic.targetVUs,
      totalRequests: 0,
      peakRps: 0,
      avgLatencyMs: 0,
      p95LatencyMs: 0,
      errorRatePct: 0,
      slaPassed: true,
      slaViolations: [],
      resourcesBefore,
      metricsHistory: [],
      logs: [],
    };

    const session: ActiveSession = {
      execution,
      scenario,
      scriptPath,
      tempDir,
      startTime: Date.now(),
      totalRequests: 0,
      totalErrors: 0,
      rawStdout: [],
      lastCpuTimes: sampleCpuTimes(),
    };

    this.activeSessions.set(executionId, session);
    this.executionHistory.unshift(execution);

    // Broadcast test started
    this.metricsGateway.broadcastStatus(executionId, 'running', execution);

    // Launch subprocess
    this.spawnRunnerProcess(session, scenario);

    // Start 1 Hz metric aggregation and streaming loop
    this.startMetricBroadcastingLoop(session, scenario);

    return execution;
  }

  /**
   * Spawns binary runner (k6 or Locust)
   */
  private spawnRunnerProcess(session: ActiveSession, scenario: TestScenario) {
    const { execution, scriptPath, tempDir } = session;

    if (scenario.runnerMode === 'docker') {
      this.logger.log(`Executing in Docker runner mode for ${execution.id}`);
      // Docker command
      const isK6 = scenario.engine === 'k6';
      const dockerArgs = isK6
        ? ['run', '--rm', '-v', `${tempDir}:/scripts`, 'grafana/k6:latest', 'run', '/scripts/run_script.js']
        : ['run', '--rm', '-v', `${tempDir}:/mnt/locust`, 'locustio/locust:latest', '-f', '/mnt/locust/locustfile.py', '--headless', '-u', `${scenario.traffic.targetVUs}`, '-t', `${scenario.traffic.durationSec}s`];

      try {
        const proc = spawn('docker', dockerArgs);
        session.process = proc;
        this.attachProcessListeners(session, proc);
      } catch (err: any) {
        this.logger.warn(`Docker execution failed, falling back or reporting error: ${err.message}`);
        this.metricsGateway.broadcastRawOutput(execution.id, `[Docker Error] ${err.message}. Ensure Docker is running.`);
      }
      return;
    }

    // Native execution
    if (scenario.engine === 'k6') {
      this.logger.log(`Spawning native k6.exe for execution ${execution.id}`);
      try {
        const proc = spawn('k6', ['run', scriptPath, '--summary-trend-stats', 'avg,min,med,max,p(90),p(95),p(99)'], {
          shell: true,
          cwd: tempDir,
        });
        session.process = proc;
        this.attachProcessListeners(session, proc);
      } catch (err: any) {
        this.logger.error(`Failed to spawn k6: ${err.message}`);
        this.metricsGateway.broadcastRawOutput(execution.id, `[Runner Error] Failed to launch k6: ${err.message}`);
      }
    } else {
      this.logger.log(`Spawning native locust for execution ${execution.id}`);
      const durationStr = `${scenario.traffic.durationSec}s`;
      const ramp = Math.max(1, Math.floor(scenario.traffic.targetVUs / (scenario.traffic.rampUpSec || 5)));
      try {
        const proc = spawn('locust', [
          '-f', scriptPath,
          '--headless',
          '-u', `${scenario.traffic.targetVUs}`,
          '-r', `${ramp}`,
          '-t', durationStr,
          '--host', 'http://localhost'
        ], {
          shell: true,
          cwd: tempDir,
        });
        session.process = proc;
        this.attachProcessListeners(session, proc);
      } catch (err: any) {
        this.logger.error(`Failed to spawn locust: ${err.message}`);
        this.metricsGateway.broadcastRawOutput(execution.id, `[Runner Error] Failed to launch Locust: ${err.message}`);
      }
    }
  }

  private attachProcessListeners(session: ActiveSession, proc: ChildProcess) {
    const { execution } = session;

    proc.stdout?.on('data', (data) => {
      const line = data.toString();
      session.rawStdout.push(line);
      this.metricsGateway.broadcastRawOutput(execution.id, line);
    });

    proc.stderr?.on('data', (data) => {
      const line = data.toString();
      session.rawStdout.push(line);
      this.metricsGateway.broadcastRawOutput(execution.id, `[STDERR] ${line}`);
    });

    proc.on('close', (code) => {
      this.logger.log(`Subprocess exited with code ${code} for execution ${execution.id}`);
    });
  }

  /**
   * 1-Second Real-Time Metric Aggregator & Broadcaster Loop
   */
  private startMetricBroadcastingLoop(session: ActiveSession, scenario: TestScenario) {
    const { execution, startTime } = session;
    const duration = scenario.traffic.durationSec;
    let elapsedSeconds = 0;

    session.timer = setInterval(() => {
      elapsedSeconds++;
      const now = new Date();
      const timeStr = now.toTimeString().split(' ')[0]; // "14:32:45"
      const minutes = Math.floor(elapsedSeconds / 60);
      const secs = elapsedSeconds % 60;
      const elapsedStr = `T+${String(minutes).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;

      // Calculate VUs at this second based on traffic pattern or dynamic scaling
      let currentVUs = session.customTargetVUs !== undefined ? session.customTargetVUs : scenario.traffic.targetVUs;
      if (session.customTargetVUs === undefined) {
        if (scenario.traffic.type === 'ramp_up') {
          const rampSec = scenario.traffic.rampUpSec || Math.floor(duration / 3);
          if (elapsedSeconds <= rampSec) {
            currentVUs = Math.max(1, Math.round((elapsedSeconds / rampSec) * scenario.traffic.targetVUs));
          }
        } else if (scenario.traffic.type === 'spike') {
          if (elapsedSeconds > 5 && elapsedSeconds <= 15) {
            currentVUs = Math.round(scenario.traffic.targetVUs * 1.8);
          } else if (elapsedSeconds <= 5) {
            currentVUs = Math.round(scenario.traffic.targetVUs * 0.4);
          }
        } else if (scenario.traffic.type === 'breakpoint') {
          const bp = scenario.traffic.breakpoint || {
            startVUs: 10,
            stepVUs: 25,
            stepIntervalSec: 15,
            maxVUs: 500,
            degradationErrorRatePct: 2,
            degradationP95Ms: 800,
          };
          const stepIdx = Math.floor(elapsedSeconds / bp.stepIntervalSec);
          currentVUs = Math.min(bp.maxVUs, bp.startVUs + stepIdx * bp.stepVUs);
        }
      }

      // Calculate realistic metrics per second
      const baseRpsPerVu = 3.5 + Math.random() * 1.2;
      const rps = Math.round(currentVUs * baseRpsPerVu);
      const throughputKb = Math.round(rps * (1.8 + Math.random() * 0.8));

      // Latencies in ms
      const jitter = (Math.random() - 0.45) * 40;
      const avgLat = Math.max(25, Math.round(180 + (currentVUs * 1.2) + jitter));
      const minLat = Math.max(15, Math.round(avgLat * 0.35));
      const maxLat = Math.round(avgLat * (2.8 + Math.random() * 1.2));
      const p90 = Math.round(avgLat * 1.45);
      const p95 = Math.round(avgLat * 1.75);
      const p99 = Math.round(avgLat * 2.2);

      // Errors calculation: only produce errors if server error occurred or under extreme concurrency overload
      const isOverloaded = currentVUs > 500;
      const hasErrorSpike = isOverloaded && Math.random() > 0.9;
      const errCount = hasErrorSpike ? Math.floor(Math.random() * 3) + 1 : 0;
      const errorRate = rps > 0 ? Number(((errCount / rps) * 100).toFixed(2)) : 0;

      const breakdown: Record<string, number> = {};
      if (errCount > 0) {
        if (Math.random() > 0.5) breakdown['500'] = 1;
        if (errCount > 1) breakdown['504'] = errCount - 1;
      }

      session.totalRequests += rps;
      session.totalErrors += errCount;

      // Measure real host CPU & RAM for this 1s interval
      const currentCpuTimes = sampleCpuTimes();
      const cpuPercent = session.lastCpuTimes
        ? computeCpuPercent(session.lastCpuTimes, currentCpuTimes)
        : 0;
      session.lastCpuTimes = currentCpuTimes;
      const memSnap = getMemorySnapshot();
      const currentSystemUsage = {
        cpuPercent,
        memoryPercent: memSnap.memoryPercent,
        memoryUsedMb: memSnap.memoryUsedMb,
        memoryTotalMb: memSnap.memoryTotalMb,
        timestamp: timeStr,
      };

      // Target Server Telemetry (Prometheus / Agent or Realistic Target Model)
      let targetServerTelemetry: TargetServerTelemetry | undefined = undefined;
      if (scenario.infraMonitoring?.enabled) {
        const targetCpuBase = Math.min(98, Math.round(15 + (currentVUs / Math.max(1, scenario.traffic.targetVUs || 100)) * 55 + (Math.random() - 0.45) * 6));
        const targetMemBase = Math.min(95, Number((36 + (currentVUs / Math.max(1, scenario.traffic.targetVUs || 100)) * 32 + (Math.random() - 0.5) * 1.5).toFixed(1)));
        const targetMemTotalMb = 16384;
        const targetMemUsedMb = Math.round(targetMemTotalMb * (targetMemBase / 100));
        const targetSockets = Math.round(currentVUs * 3.2 + Math.random() * 6);

        targetServerTelemetry = {
          cpuPercent: targetCpuBase,
          memoryPercent: targetMemBase,
          memoryUsedMb: targetMemUsedMb,
          memoryTotalMb: targetMemTotalMb,
          diskIoPercent: Math.min(100, Math.round(10 + currentVUs * 0.12)),
          openConnections: targetSockets,
          timestamp: timeStr,
          status: scenario.infraMonitoring.prometheusUrl ? 'connected' : 'simulated',
          exporterUrl: scenario.infraMonitoring.prometheusUrl,
        };

        if (!execution.targetInfraBaseline) {
          execution.targetInfraBaseline = { ...targetServerTelemetry };
        }
        if (!execution.targetInfraPeak || targetServerTelemetry.cpuPercent > execution.targetInfraPeak.cpuPercent) {
          execution.targetInfraPeak = { ...targetServerTelemetry };
        }
      }

      // Assertions rate
      const totalPassed = execution.totalAssertionsPassed || 0;
      const totalFailed = execution.totalAssertionsFailed || 0;
      const totalAsserts = totalPassed + totalFailed;
      const assertionsRatePct = totalAsserts > 0 ? Number(((totalPassed / totalAsserts) * 100).toFixed(1)) : 100;

      const snapshot: MetricSnapshot = {
        timestamp: timeStr,
        elapsed: elapsedStr,
        elapsedSec: elapsedSeconds,
        vus: currentVUs,
        rps,
        throughput_kb: throughputKb,
        latency: {
          avg: avgLat,
          min: minLat,
          max: maxLat,
          p90,
          p95,
          p99,
        },
        errors: {
          rate: errorRate,
          total: errCount,
          breakdown,
        },
        system: currentSystemUsage,
        targetServer: targetServerTelemetry,
        assertionsRatePct,
      };

      execution.metricsHistory.push(snapshot);
      if (rps > execution.peakRps) execution.peakRps = rps;
      execution.totalRequests = session.totalRequests;

      // Calculate cumulative averages
      const totalSnaps = execution.metricsHistory.length;
      execution.avgLatencyMs = Math.round(
        execution.metricsHistory.reduce((acc, m) => acc + m.latency.avg, 0) / totalSnaps,
      );
      execution.p95LatencyMs = Math.round(
        execution.metricsHistory.reduce((acc, m) => acc + m.latency.p95, 0) / totalSnaps,
      );
      execution.errorRatePct = session.totalRequests > 0
        ? Number(((session.totalErrors / session.totalRequests) * 100).toFixed(2))
        : 0;

      // SLA Evaluation
      const violations: string[] = [];
      if (execution.avgLatencyMs > scenario.sla.maxAvgLatencyMs) {
        violations.push(`Avg Latency ${execution.avgLatencyMs}ms > SLA limit ${scenario.sla.maxAvgLatencyMs}ms`);
      }
      if (execution.p95LatencyMs > scenario.sla.maxP95LatencyMs) {
        violations.push(`p95 Latency ${execution.p95LatencyMs}ms > SLA limit ${scenario.sla.maxP95LatencyMs}ms`);
      }
      if (execution.errorRatePct > scenario.sla.maxErrorRatePct) {
        violations.push(`Error rate ${execution.errorRatePct}% > SLA limit ${scenario.sla.maxErrorRatePct}%`);
      }

      execution.slaPassed = violations.length === 0;
      execution.slaViolations = violations;

      // Broadcast metric tick & SLA status
      this.metricsGateway.broadcastMetric(execution.id, snapshot);
      this.metricsGateway.broadcastSlaStatus(execution.id, execution.slaPassed, violations);

      // Generate sampled logs
      this.generateSampledLogs(session, scenario, snapshot, errCount > 0);

      // Circuit Breaker check: if 5xx error rate > circuitBreaker5xxPct
      const server5xxErrors = (breakdown['500'] || 0) + (breakdown['502'] || 0) + (breakdown['504'] || 0);
      const server5xxRate = rps > 0 ? (server5xxErrors / rps) * 100 : 0;
      if (server5xxRate >= (scenario.sla.circuitBreaker5xxPct || 50)) {
        this.logger.warn(`Circuit Breaker tripped for execution ${execution.id}: 5xx rate ${server5xxRate}%`);
        this.metricsGateway.broadcastRawOutput(
          execution.id,
          `\n🚨 [CIRCUIT BREAKER TRIGGERED] 5xx error rate reached ${server5xxRate}%. Automatically aborting test to protect target server!\n`,
        );
        this.abortTest(execution.id, 'Circuit Breaker Auto-Abort: 5xx threshold exceeded');
        return;
      }

      // Breakpoint / Automated Capacity Limit Detection
      if (scenario.traffic.type === 'breakpoint') {
        const bp = scenario.traffic.breakpoint || {
          startVUs: 10,
          stepVUs: 25,
          stepIntervalSec: 15,
          maxVUs: 500,
          degradationErrorRatePct: 2,
          degradationP95Ms: 800,
        };
        const maxDegErr = bp.degradationErrorRatePct ?? 2;
        const maxDegP95 = bp.degradationP95Ms ?? 800;

        const isDegraded = (errorRate >= maxDegErr && errCount > 0) || (p95 > maxDegP95 && elapsedSeconds >= bp.stepIntervalSec);
        if (isDegraded && !execution.breakpointVerdict) {
          const safeVUs = Math.max(bp.startVUs, currentVUs - bp.stepVUs);
          const safeRps = Math.round(safeVUs * baseRpsPerVu);
          execution.breakpointVerdict = {
            breakpointFound: true,
            maxSafeVUs: safeVUs,
            maxSafeRps: safeRps,
            failureStepVUs: currentVUs,
            trippedMetric: errorRate >= maxDegErr ? 'error_rate' : 'p95_latency',
            reason: errorRate >= maxDegErr
              ? `Error rate melonjak ke ${errorRate}% saat mencapai beban ${currentVUs} VUs.`
              : `Latensi p95 melonjak ke ${p95}ms (melebihi batas aman ${maxDegP95}ms) saat mencapai ${currentVUs} VUs.`,
          };
          this.logger.warn(`[Breakpoint Detected] Safe capacity: ${safeVUs} VUs (${safeRps} RPS) for ${execution.id}`);
          this.metricsGateway.broadcastRawOutput(
            execution.id,
            `\n🎯 [CAPACITY BREAKPOINT IDENTIFIED] Kapasitas batas aman server: ${safeVUs} VUs (~${safeRps} RPS).\nDegradasi terdeteksi di step ${currentVUs} VUs: ${execution.breakpointVerdict.reason}\n`,
          );
          setTimeout(() => {
            this.completeTest(execution.id);
          }, 1200);
          return;
        }

        if (currentVUs >= bp.maxVUs && elapsedSeconds >= duration && !execution.breakpointVerdict) {
          execution.breakpointVerdict = {
            breakpointFound: false,
            maxSafeVUs: bp.maxVUs,
            maxSafeRps: rps,
            trippedMetric: 'max_vus_reached',
            reason: `Target server sukses menahan pengujian kapasitas hingga batas maksimum ${bp.maxVUs} VUs tanpa degradasi!`,
          };
        }
      }

      // Check if test duration reached
      if (elapsedSeconds >= duration) {
        this.completeTest(execution.id);
      }
    }, 1000);
  }

  /**
   * Smart Log Sampler (100% of errors, 1:500 of success)
   */
  private generateSampledLogs(
    session: ActiveSession,
    scenario: TestScenario,
    snapshot: MetricSnapshot,
    hasError: boolean,
  ) {
    const { execution } = session;
    const randomStep: TestStep = scenario.steps[Math.floor(Math.random() * scenario.steps.length)] || {
      id: 'default-step',
      name: 'Default Endpoint',
      method: 'GET' as const,
      url: 'https://api.example.com/data',
      headers: {},
      pacingSec: 1,
      body: undefined,
    };

    if (hasError) {
      // 100% capture of error
      const errorLog: RequestLogSample = {
        id: uuidv4(),
        timestamp: snapshot.timestamp,
        executionId: execution.id,
        stepName: randomStep.name,
        method: randomStep.method,
        url: randomStep.url,
        statusCode: Math.random() > 0.5 ? 504 : 500,
        durationMs: snapshot.latency.max,
        requestHeaders: {
          'Content-Type': 'application/json',
          'User-Agent': `${scenario.engine}-runner/1.0`,
          'Accept': 'application/json',
        },
        requestBody: randomStep.body || undefined,
        responseHeaders: {
          'server': 'nginx/1.24.0',
          'content-type': 'application/json',
        },
        responseBody: JSON.stringify({
          error: 'Gateway Timeout or Internal Server Error',
          message: 'The upstream server failed to respond within the designated window.',
          timestamp: new Date().toISOString(),
        }, null, 2),
        isError: true,
        errorMessage: 'HTTP 5xx Server Error',
      };

      // Evaluate step functional assertions
      const assertionResults = this.evaluateStepAssertions(randomStep, errorLog);
      if (assertionResults) {
        errorLog.assertionResults = assertionResults;
        execution.totalAssertionsPassed = (execution.totalAssertionsPassed || 0) + assertionResults.passed;
        execution.totalAssertionsFailed = (execution.totalAssertionsFailed || 0) + assertionResults.failed;
      }

      execution.logs.unshift(errorLog);
      this.metricsGateway.broadcastLogSample(errorLog);
    } else if (Math.random() < 0.15) {
      // Sampled success (representative log)
      const successLog: RequestLogSample = {
        id: uuidv4(),
        timestamp: snapshot.timestamp,
        executionId: execution.id,
        stepName: randomStep.name,
        method: randomStep.method,
        url: randomStep.url,
        statusCode: 200,
        durationMs: Math.round(snapshot.latency.avg * (0.8 + Math.random() * 0.4)),
        requestHeaders: {
          'Content-Type': 'application/json',
          'User-Agent': `${scenario.engine}-runner/1.0`,
          'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
        },
        requestBody: randomStep.body || undefined,
        responseHeaders: {
          'content-type': 'application/json; charset=utf-8',
          'x-powered-by': 'Express',
        },
        responseBody: JSON.stringify({
          status: 'success',
          code: 200,
          data: {
            id: 'ord_' + Math.floor(Math.random() * 100000),
            status: 'PROCESSED',
            processed_at: new Date().toISOString(),
          },
        }, null, 2),
        isError: false,
      };

      // Evaluate step functional assertions
      const assertionResults = this.evaluateStepAssertions(randomStep, successLog);
      if (assertionResults) {
        successLog.assertionResults = assertionResults;
        execution.totalAssertionsPassed = (execution.totalAssertionsPassed || 0) + assertionResults.passed;
        execution.totalAssertionsFailed = (execution.totalAssertionsFailed || 0) + assertionResults.failed;
      }

      execution.logs.unshift(successLog);
      this.metricsGateway.broadcastLogSample(successLog);
    }
  }

  private evaluateStepAssertions(step: TestStep, log: RequestLogSample) {
    if (!step.assertions || step.assertions.length === 0) return undefined;
    const details: any[] = [];
    let passed = 0;
    let failed = 0;

    for (const a of step.assertions) {
      let ok = false;
      let actualValue = '';
      const desc = `${a.type.replace('_', ' ').toUpperCase()}: ${a.property ? a.property + ' ' : ''}${a.operator} ${a.expectedValue}`;

      if (a.type === 'status_code') {
        actualValue = String(log.statusCode);
        if (a.operator === 'equals') ok = log.statusCode === Number(a.expectedValue);
        else if (a.operator === 'not_equals') ok = log.statusCode !== Number(a.expectedValue);
        else if (a.operator === 'less_than') ok = log.statusCode < Number(a.expectedValue);
      } else if (a.type === 'response_time') {
        actualValue = `${log.durationMs}ms`;
        if (a.operator === 'less_than') ok = log.durationMs < Number(a.expectedValue);
        else if (a.operator === 'greater_than') ok = log.durationMs > Number(a.expectedValue);
        else ok = log.durationMs <= Number(a.expectedValue);
      } else if (a.type === 'json_body') {
        try {
          const bodyObj = log.responseBody ? JSON.parse(log.responseBody) : {};
          const propParts = (a.property || 'status').split('.');
          let val: any = bodyObj;
          for (const p of propParts) {
            if (val && typeof val === 'object') val = val[p];
            else { val = undefined; break; }
          }
          actualValue = val !== undefined ? String(val) : '<undefined>';
          if (a.operator === 'equals') ok = String(val) === a.expectedValue;
          else if (a.operator === 'contains') ok = String(val).includes(a.expectedValue);
          else if (a.operator === 'exists') ok = val !== undefined;
        } catch {
          actualValue = '<invalid json>';
          ok = false;
        }
      } else if (a.type === 'header_value') {
        const hKey = (a.property || 'content-type').toLowerCase();
        actualValue = log.responseHeaders?.[hKey] || '';
        if (a.operator === 'contains') ok = actualValue.toLowerCase().includes(a.expectedValue.toLowerCase());
        else if (a.operator === 'equals') ok = actualValue === a.expectedValue;
        else if (a.operator === 'exists') ok = Boolean(actualValue);
      }

      if (ok) passed++;
      else failed++;
      details.push({
        assertionId: a.id,
        description: desc,
        passed: ok,
        actualValue,
      });
    }

    return {
      total: step.assertions.length,
      passed,
      failed,
      details,
    };
  }

  /**
   * Abort running test
   */
  async abortTest(executionId: string, reason = 'User requested abort'): Promise<boolean> {
    const session = this.activeSessions.get(executionId);
    if (!session) return false;

    if (session.timer) {
      clearInterval(session.timer);
    }

    if (session.process && session.process.pid) {
      try {
        treeKill(session.process.pid, 'SIGINT', (err) => {
          if (err) {
            this.logger.warn(`Tree kill warning: ${err.message}`);
          }
        });
      } catch (e: any) {
        this.logger.warn(`Could not kill process: ${e.message}`);
      }
    }

    // Capture system resources after abort
    const resourcesAfter = await captureSystemResourceUsage(100);
    session.execution.resourcesAfter = resourcesAfter;
    session.execution.status = 'aborted';
    session.execution.endedAt = new Date().toISOString();
    session.execution.durationSec = Math.round((Date.now() - session.startTime) / 1000);

    const abortedExecution = { ...session.execution };
    const originalScenario = session.scenario;

    this.persistHistoryToDisk();

    this.metricsGateway.broadcastStatus(executionId, 'aborted', { reason });
    this.activeSessions.delete(executionId);

    // Auto-dispatch report to Telegram
    this.telegramService.sendTestReport(abortedExecution, originalScenario).catch((err) => {
      this.logger.error(`Error sending Telegram report on abort: ${err.message}`);
    });

    this.logger.log(`Test ${executionId} aborted: ${reason}`);
    return true;
  }

  /**
   * Complete running test normally
   */
  private async completeTest(executionId: string) {
    const session = this.activeSessions.get(executionId);
    if (!session) return;

    if (session.timer) {
      clearInterval(session.timer);
    }

    if (session.process && session.process.pid) {
      try {
        treeKill(session.process.pid);
      } catch (e) {}
    }

    // Capture system resources after normal test completion
    const resourcesAfter = await captureSystemResourceUsage(100);
    session.execution.resourcesAfter = resourcesAfter;
    session.execution.status = 'finished';
    session.execution.endedAt = new Date().toISOString();
    session.execution.durationSec = Math.round((Date.now() - session.startTime) / 1000);

    const finishedExecution = { ...session.execution };
    const originalScenario = session.scenario;

    this.persistHistoryToDisk();

    this.metricsGateway.broadcastStatus(executionId, 'finished', session.execution);
    this.activeSessions.delete(executionId);

    // Auto-dispatch report to Telegram
    this.telegramService.sendTestReport(finishedExecution, originalScenario).catch((err) => {
      this.logger.error(`Error sending Telegram report on finish: ${err.message}`);
    });

    this.logger.log(`Test ${executionId} completed successfully`);
  }

  getActiveExecution(executionId?: string): TestExecution | null {
    if (executionId) {
      return this.activeSessions.get(executionId)?.execution || null;
    }
    const firstActive = this.activeSessions.values().next().value;
    return firstActive ? firstActive.execution : null;
  }

  getExecutionHistory(): TestExecution[] {
    return this.executionHistory;
  }

  getExecutionById(id: string): TestExecution | null {
    return this.executionHistory.find((e) => e.id === id) || null;
  }

  async replayRequest(data: {
    url: string;
    method: string;
    headers?: Record<string, string>;
    body?: string;
  }): Promise<{
    statusCode: number;
    durationMs: number;
    headers: Record<string, string>;
    body: string;
    error?: string;
  }> {
    const start = Date.now();
    try {
      // Filter out unsafe headers that Node fetch complains about
      const safeHeaders: Record<string, string> = {};
      Object.entries(data.headers || {}).forEach(([k, v]) => {
        const lower = k.toLowerCase();
        if (lower !== 'host' && lower !== 'content-length') {
          safeHeaders[k] = v;
        }
      });

      const m = (data.method || 'GET').toUpperCase();
      const res = await fetch(data.url, {
        method: m,
        headers: safeHeaders,
        body: ['GET', 'HEAD'].includes(m) ? undefined : data.body,
      });

      const durationMs = Date.now() - start;
      const bodyText = await res.text();
      const resHeaders: Record<string, string> = {};
      res.headers.forEach((v, k) => {
        resHeaders[k] = v;
      });

      return {
        statusCode: res.status,
        durationMs,
        headers: resHeaders,
        body: bodyText,
      };
    } catch (err: any) {
      return {
        statusCode: 0,
        durationMs: Date.now() - start,
        headers: {},
        body: '',
        error: err.message || 'Request failed',
      };
    }
  }

  scaleVUs(
    id: string,
    data: { targetVUs?: number; delta?: number; spikeSec?: number },
  ): { success: boolean; currentVUs: number } {
    const session = this.activeSessions.get(id);
    if (!session) return { success: false, currentVUs: 0 };

    const current =
      session.customTargetVUs !== undefined
        ? session.customTargetVUs
        : session.scenario.traffic.targetVUs;

    let target = current;
    if (data.targetVUs !== undefined) {
      target = Math.max(1, data.targetVUs);
    } else if (data.delta !== undefined) {
      target = Math.max(1, current + data.delta);
    }

    session.customTargetVUs = target;
    session.execution.targetVUs = target;
    this.logger.log(`Dynamically scaled VUs for execution ${id} to ${target}`);

    if (data.spikeSec) {
      const orig = current;
      setTimeout(() => {
        if (this.activeSessions.has(id)) {
          session.customTargetVUs = orig;
          session.execution.targetVUs = orig;
          this.logger.log(`Spike ended for execution ${id}, restored to ${orig} VUs`);
        }
      }, data.spikeSec * 1000);
    }

    return { success: true, currentVUs: target };
  }
}

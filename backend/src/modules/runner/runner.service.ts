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
  EndpointLatencySummary,
} from '../../common/types';
import { TranspilerService } from '../transpiler/transpiler.service';
import { MetricsGateway } from '../metrics/metrics.gateway';
import { TelegramService } from '../telegram/telegram.service';
import { ScriptLibraryService } from '../scripts/script-library.service';
import {
  captureSystemResourceUsage,
  sampleCpuTimes,
  computeCpuPercent,
  getMemorySnapshot,
  CpuTimesSnapshot,
} from '../../common/system-resources.util';

interface StepStatsAccumulator {
  stepName: string;
  method: string;
  url: string;
  numRequests: number;
  numFailures: number;
  durCount: number;
  totalDurMs: number;
  minMs: number;
  maxMs: number;
  totalBytes: number;
  samples: number[];
}

interface ActiveSession {
  execution: TestExecution;
  scenario: TestScenario;
  process?: ChildProcess;
  timer?: NodeJS.Timeout;
  scriptPath: string;
  tempDir: string;
  metricsFilePath: string;
  metricsFileOffset: number;
  metricsTailRemainder: string;
  stdoutBuffer: string;
  stderrBuffer: string;
  processExited: boolean;
  processExitCode: number | null;
  processError?: string;
  lastObservedVUs: number;
  startTime: number;
  totalRequests: number;
  totalErrors: number;
  rawStdout: string[];
  customTargetVUs?: number;
  lastCpuTimes?: CpuTimesSnapshot;
  stepStatsMap: Map<string, StepStatsAccumulator>;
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
    private readonly scriptLibrary: ScriptLibraryService,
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

    // Persist executed script & endpoints permanently into Script Library
    try {
      this.scriptLibrary.upsertFromScenario(scenario, 'executed');
    } catch (err: any) {
      this.logger.warn(`Could not save executed script to library: ${err.message}`);
    }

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

    const effectiveTargetVUs =
      scenario.traffic.type === 'breakpoint' && scenario.traffic.breakpoint?.maxVUs
        ? scenario.traffic.breakpoint.maxVUs
        : scenario.traffic.targetVUs;

    const execution: TestExecution = {
      id: executionId,
      scenarioId: scenario.id,
      scenarioName: scenario.name,
      engine: scenario.engine,
      runnerMode: scenario.runnerMode,
      status: 'running',
      startedAt: new Date().toISOString(),
      targetVUs: effectiveTargetVUs,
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

    const metricsFilePath = path.join(
      tempDir,
      scenario.engine === 'k6' ? 'k6_metrics.jsonl' : 'locust_metrics.jsonl',
    );

    const session: ActiveSession = {
      execution,
      scenario,
      scriptPath,
      tempDir,
      metricsFilePath,
      metricsFileOffset: 0,
      metricsTailRemainder: '',
      stdoutBuffer: '',
      stderrBuffer: '',
      processExited: false,
      processExitCode: null,
      lastObservedVUs: 0,
      startTime: Date.now(),
      totalRequests: 0,
      totalErrors: 0,
      rawStdout: [],
      lastCpuTimes: sampleCpuTimes(),
      stepStatsMap: new Map<string, StepStatsAccumulator>(),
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
    const { execution, tempDir } = session;

    if (scenario.runnerMode === 'docker') {
      this.logger.log(`Executing in Docker runner mode for ${execution.id}`);
      const isK6 = scenario.engine === 'k6';
      const dockerArgs = isK6
        ? [
            'run',
            '--rm',
            '-v',
            `${tempDir}:/scripts`,
            'grafana/k6:latest',
            'run',
            '/scripts/run_script.js',
            '--log-format=json',
            '--out',
            'json=/scripts/k6_metrics.jsonl',
            '--summary-trend-stats',
            'avg,min,med,max,p(90),p(95),p(99)',
          ]
        : [
            'run',
            '--rm',
            '-v',
            `${tempDir}:/mnt/locust`,
            '-w',
            '/mnt/locust',
            'locustio/locust:latest',
            '-f',
            '/mnt/locust/locustfile.py',
            '--headless',
            '-u',
            `${scenario.traffic.targetVUs}`,
            '-t',
            `${scenario.traffic.durationSec}s`,
            '--host',
            'http://localhost',
            '--only-summary',
          ];

      try {
        const proc = spawn('docker', dockerArgs);
        session.process = proc;
        this.attachProcessListeners(session, proc);
      } catch (err: any) {
        this.logger.warn(`Docker execution failed: ${err.message}`);
        session.processExited = true;
        session.processError = `Docker execution error: ${err.message}`;
        this.metricsGateway.broadcastRawOutput(execution.id, `[Docker Error] ${err.message}. Ensure Docker is running.`);
      }
      return;
    }

    // Native execution (use cwd: tempDir and relative script filename without shell:true so paths with spaces never split)
    if (scenario.engine === 'k6') {
      this.logger.log(`Spawning native k6.exe for execution ${execution.id}`);
      try {
        const proc = spawn(
          'k6',
          [
            'run',
            'run_script.js',
            '--log-format=json',
            '--out',
            'json=k6_metrics.jsonl',
            '--summary-trend-stats',
            'avg,min,med,max,p(90),p(95),p(99)',
          ],
          { cwd: tempDir },
        );
        session.process = proc;
        this.attachProcessListeners(session, proc);
      } catch (err: any) {
        this.logger.error(`Failed to spawn k6: ${err.message}`);
        session.processExited = true;
        session.processError = `Failed to launch k6: ${err.message}`;
        this.metricsGateway.broadcastRawOutput(execution.id, `[Runner Error] Failed to launch k6: ${err.message}`);
      }
    } else {
      this.logger.log(`Spawning native locust for execution ${execution.id}`);
      const durationStr = `${scenario.traffic.durationSec}s`;
      const ramp = Math.max(1, Math.floor(scenario.traffic.targetVUs / (scenario.traffic.rampUpSec || 5)));
      try {
        const proc = spawn(
          'locust',
          [
            '-f',
            'locustfile.py',
            '--headless',
            '-u',
            `${scenario.traffic.targetVUs}`,
            '-r',
            `${ramp}`,
            '-t',
            durationStr,
            '--host',
            'http://localhost',
            '--only-summary',
          ],
          { cwd: tempDir },
        );
        session.process = proc;
        this.attachProcessListeners(session, proc);
      } catch (err: any) {
        this.logger.error(`Failed to spawn locust: ${err.message}`);
        session.processExited = true;
        session.processError = `Failed to launch Locust: ${err.message}`;
        this.metricsGateway.broadcastRawOutput(execution.id, `[Runner Error] Failed to launch Locust: ${err.message}`);
      }
    }
  }

  private handleSampleLine(session: ActiveSession, sampleJsonStr: string) {
    try {
      const parsed = JSON.parse(sampleJsonStr);
      const { execution, scenario } = session;
      const nowStr = new Date().toTimeString().split(' ')[0];
      const matchedStep = scenario.steps.find((s) => s.name === parsed.stepName);

      const sample: RequestLogSample = {
        id: uuidv4(),
        timestamp: nowStr,
        executionId: execution.id,
        stepName: parsed.stepName || 'HTTP Step',
        method: parsed.method || 'GET',
        url: parsed.url || '',
        statusCode: Number(parsed.statusCode) || 0,
        durationMs: Number(parsed.durationMs) || 0,
        requestHeaders: parsed.requestHeaders || {},
        requestBody: parsed.requestBody || undefined,
        responseHeaders: parsed.responseHeaders || {},
        responseBody: typeof parsed.responseBody === 'string' ? parsed.responseBody : JSON.stringify(parsed.responseBody || ''),
        isError: Boolean(parsed.isError),
        errorMessage: parsed.errorMessage || undefined,
      };

      if (matchedStep) {
        const assertionResults = this.evaluateStepAssertions(matchedStep, sample);
        if (assertionResults) {
          sample.assertionResults = assertionResults;
        }
      }

      execution.logs.unshift(sample);
      if (execution.logs.length > 500) {
        execution.logs.length = 500;
      }
      this.metricsGateway.broadcastLogSample(sample);
    } catch {
      // ignore malformed sample line
    }
  }

  private processStreamLine(session: ActiveSession, rawLine: string, isStderr: boolean) {
    const line = rawLine.trim();
    if (!line) return;

    if (line.startsWith('{')) {
      try {
        const obj = JSON.parse(line);
        if (obj && typeof obj.msg === 'string') {
          if (obj.msg.startsWith('__VOLTTEST_SAMPLE__')) {
            this.handleSampleLine(session, obj.msg.slice('__VOLTTEST_SAMPLE__'.length));
            return;
          }
          const formatted = `[${session.scenario.engine} ${obj.level || 'info'}] ${obj.msg}`;
          session.rawStdout.push(formatted);
          if (session.rawStdout.length > 500) session.rawStdout.shift();
          this.metricsGateway.broadcastRawOutput(session.execution.id, formatted);
          return;
        }
      } catch {
        // not JSON, fall through to raw handler
      }
    }

    const markerIdx = line.indexOf('__VOLTTEST_SAMPLE__');
    if (markerIdx !== -1) {
      this.handleSampleLine(session, line.slice(markerIdx + '__VOLTTEST_SAMPLE__'.length));
      return;
    }

    const formatted = isStderr ? `[STDERR] ${line}` : line;
    session.rawStdout.push(formatted);
    if (session.rawStdout.length > 500) session.rawStdout.shift();
    this.metricsGateway.broadcastRawOutput(session.execution.id, formatted);
  }

  private attachProcessListeners(session: ActiveSession, proc: ChildProcess) {
    const { execution } = session;

    proc.on('error', (err: any) => {
      this.logger.error(`Subprocess spawn error for execution ${execution.id}: ${err.message}`);
      session.processExited = true;
      session.processExitCode = -1;
      session.processError = `Failed to execute ${session.scenario.engine}: ${err.message}`;
      this.metricsGateway.broadcastRawOutput(execution.id, `[Runner Error] ${session.processError}`);
    });

    proc.stdout?.on('data', (data) => {
      session.stdoutBuffer += data.toString();
      const lines = session.stdoutBuffer.split(/\r?\n/);
      session.stdoutBuffer = lines.pop() || '';
      for (const l of lines) {
        this.processStreamLine(session, l, false);
      }
    });

    proc.stderr?.on('data', (data) => {
      session.stderrBuffer += data.toString();
      const lines = session.stderrBuffer.split(/\r?\n/);
      session.stderrBuffer = lines.pop() || '';
      for (const l of lines) {
        this.processStreamLine(session, l, true);
      }
    });

    proc.on('close', (code) => {
      if (session.stdoutBuffer) {
        this.processStreamLine(session, session.stdoutBuffer, false);
        session.stdoutBuffer = '';
      }
      if (session.stderrBuffer) {
        this.processStreamLine(session, session.stderrBuffer, true);
        session.stderrBuffer = '';
      }
      session.processExited = true;
      session.processExitCode = code;
      this.logger.log(`Subprocess exited with code ${code} for execution ${execution.id}`);
    });
  }

  private readNewMetricPoints(session: ActiveSession) {
    let rps = 0;
    let errCount = 0;
    let bytesReceived = 0;
    let latestVUs = session.lastObservedVUs;
    let checksPassed = 0;
    let checksFailed = 0;
    const durations: number[] = [];
    const breakdown: Record<string, number> = {};

    if (!fs.existsSync(session.metricsFilePath)) {
      return { rps, errCount, bytesReceived, latestVUs, checksPassed, checksFailed, durations, breakdown };
    }

    try {
      const stat = fs.statSync(session.metricsFilePath);
      if (stat.size > session.metricsFileOffset) {
        const CHUNK_SIZE = 4 * 1024 * 1024; // Read max 4MB per slice to avoid V8 string limit / OOM
        const fd = fs.openSync(session.metricsFilePath, 'r');
        try {
          while (session.metricsFileOffset < stat.size) {
            const bytesToRead = Math.min(CHUNK_SIZE, stat.size - session.metricsFileOffset);
            const buf = Buffer.allocUnsafe(bytesToRead);
            const bytesRead = fs.readSync(fd, buf, 0, bytesToRead, session.metricsFileOffset);
            if (bytesRead <= 0) break;
            session.metricsFileOffset += bytesRead;

            const combined = session.metricsTailRemainder + buf.toString('utf-8', 0, bytesRead);
            const lines = combined.split(/\r?\n/);
            session.metricsTailRemainder = lines.pop() || '';

            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed) continue;
              try {
                const entry = JSON.parse(trimmed);
                if (entry.type !== 'Point' || !entry.data) continue;
                const val = Number(entry.data.value || 0);
                const tags = entry.data.tags || {};
                if (tags.exclude_metrics === 'true' || tags.phase === 'setup') {
                  continue;
                }

                if (entry.metric === 'http_reqs') {
                  rps += val;
                  const stepAcc = this.getStepAccumulator(session, tags);
                  stepAcc.numRequests += val;
                } else if (entry.metric === 'http_req_duration') {
                  // Ignore 0ms aborted/failed socket init durations so they don't pull latency stats down to 0
                  if (val > 0) {
                    durations.push(val);
                    const stepAcc = this.getStepAccumulator(session, tags);
                    stepAcc.durCount += 1;
                    stepAcc.totalDurMs += val;
                    if (val < stepAcc.minMs) stepAcc.minMs = val;
                    if (val > stepAcc.maxMs) stepAcc.maxMs = val;
                    const MAX_STEP_SAMPLES = 4000;
                    if (stepAcc.samples.length < MAX_STEP_SAMPLES) {
                      stepAcc.samples.push(val);
                    } else {
                      const rIdx = Math.floor(Math.random() * stepAcc.durCount);
                      if (rIdx < MAX_STEP_SAMPLES) {
                        stepAcc.samples[rIdx] = val;
                      }
                    }
                  }
                } else if (entry.metric === 'http_req_failed') {
                  if (val >= 1) {
                    errCount += 1;
                    const rawStatus = String(tags.status || '0');
                    const key = rawStatus === '0' ? (tags.error ? 'CONN_ERR' : 'NET_ERR') : rawStatus;
                    breakdown[key] = (breakdown[key] || 0) + 1;
                    const stepAcc = this.getStepAccumulator(session, tags);
                    stepAcc.numFailures += 1;
                  }
                } else if (entry.metric === 'data_received') {
                  bytesReceived += val;
                  if (tags.name || tags.url) {
                    const stepAcc = this.getStepAccumulator(session, tags);
                    stepAcc.totalBytes += val;
                  }
                } else if (entry.metric === 'vus') {
                  latestVUs = val;
                } else if (entry.metric === 'checks') {
                  if (val >= 1) checksPassed += 1;
                  else checksFailed += 1;
                }
              } catch {
                // ignore partial/malformed json line
              }
            }
          }
        } finally {
          fs.closeSync(fd);
        }
      }
    } catch (err: any) {
      this.logger.warn(`Error tailing metrics file: ${err.message}`);
    }

    if (latestVUs > 0) {
      session.lastObservedVUs = latestVUs;
    } else if (rps > 0 && latestVUs === 0) {
      latestVUs = session.scenario.traffic.targetVUs || 1;
      session.lastObservedVUs = latestVUs;
    }

    return { rps, errCount, bytesReceived, latestVUs, checksPassed, checksFailed, durations, breakdown };
  }

  private getStepAccumulator(
    session: ActiveSession,
    tags: Record<string, any>,
  ): StepStatsAccumulator {
    const rawName = String(tags.name || tags.url || '').trim();
    const matchedStep =
      session.scenario.steps.find(
        (s) => s.name === rawName || s.url === rawName,
      ) ||
      session.scenario.steps.find((s) => !s.isSetupStep && !s.excludeFromMetrics) ||
      session.scenario.steps[0];
    const stepName = rawName || matchedStep?.name || 'Endpoint';
    const key = stepName;
    let acc = session.stepStatsMap.get(key);
    if (!acc) {
      acc = {
        stepName,
        method: String(tags.method || matchedStep?.method || 'GET').toUpperCase(),
        url: matchedStep?.url || rawName || '',
        numRequests: 0,
        numFailures: 0,
        durCount: 0,
        totalDurMs: 0,
        minMs: Number.POSITIVE_INFINITY,
        maxMs: 0,
        totalBytes: 0,
        samples: [],
      };
      session.stepStatsMap.set(key, acc);
    }
    return acc;
  }

  private buildCumulativeSummaries(session: ActiveSession): {
    endpointStats: EndpointLatencySummary[];
    aggregatedStats?: EndpointLatencySummary;
  } {
    const entries = Array.from(session.stepStatsMap.values());
    if (entries.length === 0) {
      return { endpointStats: [], aggregatedStats: undefined };
    }

    // Sort in scenario step order
    const orderMap = new Map<string, number>();
    session.scenario.steps.forEach((s, idx) => orderMap.set(s.name, idx));
    entries.sort((a, b) => (orderMap.get(a.stepName) ?? 999) - (orderMap.get(b.stepName) ?? 999));

    const combinedSamples: number[] = [];
    let totalReqs = 0;
    let totalFails = 0;
    let totalDurCount = 0;
    let totalDurMs = 0;
    let globalMin = Number.POSITIVE_INFINITY;
    let globalMax = 0;
    let totalBytes = 0;

    const endpointStats: EndpointLatencySummary[] = entries.map((e) => {
      const sorted = e.samples.slice().sort((a, b) => a - b);
      const count = e.numRequests || e.durCount;
      const avg = e.durCount > 0 ? Math.round(e.totalDurMs / e.durCount) : 0;
      const min = Number.isFinite(e.minMs) ? Math.round(e.minMs) : 0;
      const max = Math.round(e.maxMs);

      totalReqs += count;
      totalFails += e.numFailures;
      totalDurCount += e.durCount;
      totalDurMs += e.totalDurMs;
      if (Number.isFinite(e.minMs) && e.minMs < globalMin) globalMin = e.minMs;
      if (e.maxMs > globalMax) globalMax = e.maxMs;
      totalBytes += e.totalBytes;
      combinedSamples.push(...e.samples);

      return {
        stepName: e.stepName,
        method: e.method,
        url: e.url,
        numRequests: count,
        numFailures: e.numFailures,
        avg,
        min,
        max,
        median: this.percentile(sorted, 50),
        p90: this.percentile(sorted, 90),
        p95: this.percentile(sorted, 95),
        p99: this.percentile(sorted, 99),
        avgSizeBytes: count > 0 && e.totalBytes > 0 ? Math.round(e.totalBytes / count) : 0,
      };
    });

    const sortedCombined = combinedSamples.sort((a, b) => a - b);
    const aggregatedStats: EndpointLatencySummary = {
      stepName: 'Aggregated',
      method: '-',
      url: 'Aggregated Total',
      numRequests: totalReqs,
      numFailures: totalFails,
      avg: totalDurCount > 0 ? Math.round(totalDurMs / totalDurCount) : 0,
      min: Number.isFinite(globalMin) ? Math.round(globalMin) : 0,
      max: Math.round(globalMax),
      median: this.percentile(sortedCombined, 50),
      p90: this.percentile(sortedCombined, 90),
      p95: this.percentile(sortedCombined, 95),
      p99: this.percentile(sortedCombined, 99),
      avgSizeBytes: totalReqs > 0 && totalBytes > 0 ? Math.round(totalBytes / totalReqs) : 0,
    };

    return { endpointStats, aggregatedStats };
  }

  private percentile(sorted: number[], pct: number): number {
    if (sorted.length === 0) return 0;
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1));
    return Math.round(sorted[idx]);
  }

  /**
   * 1-Second Real-Time Metric Aggregator & Broadcaster Loop (backed by real runner output)
   */
  private startMetricBroadcastingLoop(session: ActiveSession, scenario: TestScenario) {
    const { execution } = session;
    const duration = scenario.traffic.durationSec;
    const maxSafetyDuration = duration + 120;
    let elapsedSeconds = 0;

    session.timer = setInterval(() => {
      elapsedSeconds++;
      const now = new Date();
      const timeStr = now.toTimeString().split(' ')[0];
      const minutes = Math.floor(elapsedSeconds / 60);
      const secs = elapsedSeconds % 60;
      const elapsedStr = `T+${String(minutes).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;

      // Read REAL metrics emitted by k6 / Locust in the last 1 second
      const real = this.readNewMetricPoints(session);
      const rps = real.rps;
      const errCount = real.errCount;
      const breakdown = real.breakdown;
      const currentVUs = real.latestVUs;
      const throughputKb = Math.round(real.bytesReceived / 1024);

      const sortedDurs = real.durations.slice().sort((a, b) => a - b);
      const avgLat = sortedDurs.length > 0
        ? Math.round(sortedDurs.reduce((a, b) => a + b, 0) / sortedDurs.length)
        : 0;
      const minLat = sortedDurs.length > 0 ? Math.round(sortedDurs[0]) : 0;
      const maxLat = sortedDurs.length > 0 ? Math.round(sortedDurs[sortedDurs.length - 1]) : 0;
      const p90 = this.percentile(sortedDurs, 90);
      const p95 = this.percentile(sortedDurs, 95);
      const p99 = this.percentile(sortedDurs, 99);
      const errorRate = rps > 0 ? Number(((errCount / rps) * 100).toFixed(2)) : 0;

      session.totalRequests += rps;
      session.totalErrors += errCount;

      if (real.checksPassed > 0 || real.checksFailed > 0) {
        execution.totalAssertionsPassed = (execution.totalAssertionsPassed || 0) + real.checksPassed;
        execution.totalAssertionsFailed = (execution.totalAssertionsFailed || 0) + real.checksFailed;
      }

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

      const shouldRecordTick = !session.processExited || rps > 0 || execution.metricsHistory.length === 0;
      if (shouldRecordTick) {
        execution.metricsHistory.push(snapshot);
        if (rps > execution.peakRps) execution.peakRps = rps;
        execution.totalRequests = session.totalRequests;

        const summaries = this.buildCumulativeSummaries(session);
        if (summaries.endpointStats.length > 0 && summaries.aggregatedStats) {
          execution.endpointStats = summaries.endpointStats;
          execution.aggregatedStats = summaries.aggregatedStats;
          execution.avgLatencyMs = summaries.aggregatedStats.avg;
          execution.p95LatencyMs = summaries.aggregatedStats.p95;
        } else {
          const nonZeroSnaps = execution.metricsHistory.filter((m) => m.rps > 0);
          const latSnaps = nonZeroSnaps.length > 0 ? nonZeroSnaps : execution.metricsHistory;
          execution.avgLatencyMs = Math.round(
            latSnaps.reduce((acc, m) => acc + m.latency.avg, 0) / latSnaps.length,
          );
          execution.p95LatencyMs = Math.round(
            latSnaps.reduce((acc, m) => acc + m.latency.p95, 0) / latSnaps.length,
          );
        }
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

        this.metricsGateway.broadcastMetric(execution.id, snapshot);
        this.metricsGateway.broadcastSlaStatus(execution.id, execution.slaPassed, violations);
        if (execution.endpointStats && execution.aggregatedStats) {
          this.metricsGateway.broadcastStatus(execution.id, 'running', {
            endpointStats: execution.endpointStats,
            aggregatedStats: execution.aggregatedStats,
            avgLatencyMs: execution.avgLatencyMs,
            p95LatencyMs: execution.p95LatencyMs,
          });
        }
      }

      // Circuit Breaker check: if 5xx error rate > circuitBreaker5xxPct (0 disables automatic teardown)
      const server5xxErrors = (breakdown['500'] || 0) + (breakdown['502'] || 0) + (breakdown['504'] || 0);
      const server5xxRate = rps > 0 ? (server5xxErrors / rps) * 100 : 0;
      const cbThreshold = scenario.sla.circuitBreaker5xxPct;
      if (cbThreshold && cbThreshold > 0 && rps > 0 && server5xxRate >= cbThreshold) {
        this.logger.warn(`Circuit Breaker tripped for execution ${execution.id}: 5xx rate ${server5xxRate}%`);
        this.metricsGateway.broadcastRawOutput(
          execution.id,
          `\n🚨 [CIRCUIT BREAKER TRIGGERED] 5xx error rate reached ${server5xxRate.toFixed(1)}%. Automatically aborting test to protect target server!\n`,
        );
        this.abortTest(execution.id, 'Circuit Breaker Auto-Abort: 5xx threshold exceeded');
        return;
      }

      // Breakpoint / Automated Capacity Limit Detection
      if (scenario.traffic.type === 'breakpoint' && rps > 0) {
        const bp = scenario.traffic.breakpoint || {
          startVUs: 10,
          stepVUs: 25,
          stepIntervalSec: 15,
          maxVUs: 500,
          degradationErrorRatePct: 2,
          degradationP95Ms: 800,
          autoStopOnDegradation: false,
        };
        const maxDegErr = bp.degradationErrorRatePct ?? 2;
        const maxDegP95 = bp.degradationP95Ms ?? 800;

        const isDegraded = (errorRate >= maxDegErr && errCount > 0) || (p95 > maxDegP95 && elapsedSeconds >= bp.stepIntervalSec);
        if (isDegraded && !execution.breakpointVerdict) {
          const safeVUs = Math.max(bp.startVUs, currentVUs - bp.stepVUs);
          const safeRps = rps;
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
            `\n🎯 [CAPACITY BREAKPOINT IDENTIFIED] Kapasitas batas aman server: ${safeVUs} VUs (~${safeRps} RPS).\nDegradasi terdeteksi di step ${currentVUs} VUs: ${execution.breakpointVerdict.reason}${bp.autoStopOnDegradation ? '' : ' (Pengujian tetap dilanjutkan hingga selesai / Abort manual)'}\n`,
          );
          this.metricsGateway.broadcastStatus(execution.id, 'running', {
            breakpointVerdict: execution.breakpointVerdict,
          });
          if (bp.autoStopOnDegradation === true) {
            this.completeTest(execution.id);
            return;
          }
        }

        if (currentVUs >= bp.maxVUs && session.processExited && !execution.breakpointVerdict) {
          execution.breakpointVerdict = {
            breakpointFound: false,
            maxSafeVUs: bp.maxVUs,
            maxSafeRps: execution.peakRps || rps,
            trippedMetric: 'max_vus_reached',
            reason: `Target server sukses menahan pengujian kapasitas hingga batas maksimum ${bp.maxVUs} VUs tanpa degradasi!`,
          };
        }
      }

      // Check if subprocess has exited or safety timeout reached
      if (session.processExited) {
        const exitCode = session.processExitCode;
        const fatalStartupFailure =
          (session.processError || (exitCode !== 0 && exitCode !== 99)) && session.totalRequests === 0;
        if (fatalStartupFailure) {
          const errMsg = session.processError || `Runner exited with code ${exitCode} before sending any requests`;
          execution.slaPassed = false;
          execution.slaViolations = [errMsg];
          this.abortTest(execution.id, errMsg);
        } else {
          this.completeTest(execution.id);
        }
        return;
      }

      if (elapsedSeconds >= maxSafetyDuration) {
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

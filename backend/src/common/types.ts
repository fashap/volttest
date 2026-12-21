export type EngineType = 'k6' | 'locust';
export type RunnerMode = 'native' | 'docker';
export type FlowType = 'single' | 'chained';
export type TrafficPatternType = 'constant' | 'ramp_up' | 'spike' | 'breakpoint';
export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';

export type AssertionType = 'status_code' | 'json_body' | 'response_time' | 'header_value';
export type AssertionOperator = 'equals' | 'not_equals' | 'contains' | 'less_than' | 'greater_than' | 'exists';

export interface StepAssertion {
  id: string;
  type: AssertionType;
  operator: AssertionOperator;
  property?: string; // JSON path (e.g. "status", "data.user.id") or header name
  expectedValue: string; // e.g. "200", "SUCCESS", "400"
}

export interface VariableExtractor {
  id: string;
  source: 'body_json' | 'header';
  expression: string; // e.g. "token", "data.user.id", "Set-Cookie"
  variableName: string; // e.g. "authToken"
}

export interface TestStep {
  id: string;
  name: string;
  method: HttpMethod;
  url: string;
  headers: Record<string, string>;
  body?: string;
  pacingSec: number; // think time after step
  extractors?: VariableExtractor[];
  assertions?: StepAssertion[];
  isSetupStep?: boolean; // Run once before VUs start & exclude from P95/SLA metrics
  excludeFromMetrics?: boolean; // Run normally per VU/iteration, but exclude from P95/SLA metrics
}

export interface BreakpointConfig {
  startVUs: number; // e.g. 20
  stepVUs: number; // e.g. 25
  stepIntervalSec: number; // e.g. 15
  maxVUs: number; // e.g. 500
  degradationErrorRatePct?: number; // e.g. 2
  degradationP95Ms?: number; // e.g. 1000
  autoStopOnDegradation?: boolean; // default false: record verdict & let test continue until finished/manual abort
}

export interface TrafficShapingConfig {
  type: TrafficPatternType;
  targetVUs: number;
  durationSec: number;
  rampUpSec?: number;
  breakpoint?: BreakpointConfig;
}

export interface SLACriteria {
  maxAvgLatencyMs: number;
  maxP90LatencyMs: number;
  maxP95LatencyMs: number;
  maxErrorRatePct: number;
  circuitBreaker5xxPct: number;
}

export interface DataFeederConfig {
  enabled: boolean;
  fileName?: string;
  csvContent?: string;
  strategy: 'sequential' | 'random' | 'unique_per_vu';
  columns?: string[];
}

export interface TargetServerTelemetry {
  cpuPercent: number;
  memoryPercent: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  diskIoPercent?: number;
  openConnections?: number;
  timestamp: string;
  status: 'connected' | 'simulated' | 'unreachable';
  exporterUrl?: string;
}

export interface InfrastructureMonitoringConfig {
  enabled: boolean;
  prometheusUrl?: string;
  targetHost?: string;
  pollingIntervalSec?: number;
  exporterType?: 'prometheus_node_exporter' | 'spring_actuator' | 'custom_agent' | 'simulated';
}

export interface TestScenario {
  id: string;
  name: string;
  description?: string;
  engine: EngineType;
  runnerMode: RunnerMode;
  flowType: FlowType;
  traffic: TrafficShapingConfig;
  sla: SLACriteria;
  failFast: boolean;
  steps: TestStep[];
  dataFeeder?: DataFeederConfig;
  infraMonitoring?: InfrastructureMonitoringConfig;
  createdAt: string;
  updatedAt: string;
}

export interface TestSchedule {
  id: string;
  name: string;
  scenarioId: string;
  scenarioName: string;
  cronExpression: string;
  enabled: boolean;
  notifyTelegram: boolean;
  lastRunAt?: string;
  nextRunAt?: string;
  lastStatus?: 'passed' | 'failed' | 'aborted' | 'none';
  createdAt: string;
}

export interface LatencyMetric {
  avg: number;
  min: number;
  max: number;
  p90: number;
  p95: number;
  p99: number;
}

export interface ErrorBreakdown {
  [statusCode: string]: number; // e.g. "401": 2, "500": 12, "timeout": 3
}

export interface ErrorMetric {
  rate: number; // percentage, e.g. 1.5
  total: number;
  breakdown: ErrorBreakdown;
}

export interface SystemResourceUsage {
  cpuPercent: number;
  memoryPercent: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  timestamp?: string;
}

export interface BreakpointVerdict {
  breakpointFound: boolean;
  maxSafeVUs: number;
  maxSafeRps: number;
  failureStepVUs?: number;
  trippedMetric?: 'error_rate' | 'p95_latency' | 'max_vus_reached';
  reason: string;
}

export interface MetricSnapshot {
  timestamp: string; // e.g. "14:32:45"
  elapsed: string; // e.g. "T+02m 45s"
  elapsedSec: number;
  vus: number;
  rps: number;
  throughput_kb: number;
  latency: LatencyMetric;
  errors: ErrorMetric;
  system?: SystemResourceUsage;
  targetServer?: TargetServerTelemetry;
  assertionsRatePct?: number;
}

export interface AssertionResultDetail {
  assertionId: string;
  description: string;
  passed: boolean;
  actualValue?: string;
}

export interface StepAssertionResults {
  total: number;
  passed: number;
  failed: number;
  details: AssertionResultDetail[];
}

export interface RequestLogSample {
  id: string;
  timestamp: string;
  executionId: string;
  stepName: string;
  method: HttpMethod;
  url: string;
  statusCode: number;
  durationMs: number;
  requestHeaders: Record<string, string>;
  requestBody?: string;
  responseHeaders: Record<string, string>;
  responseBody?: string;
  isError: boolean;
  errorMessage?: string;
  assertionResults?: StepAssertionResults;
}

export interface EndpointLatencySummary {
  stepName: string;
  method: string;
  url: string;
  numRequests: number;
  numFailures: number;
  avg: number;
  min: number;
  max: number;
  median: number;
  p90: number;
  p95: number;
  p99: number;
  avgSizeBytes: number;
}

export interface TestExecution {
  id: string;
  scenarioId: string;
  scenarioName: string;
  engine: EngineType;
  runnerMode: RunnerMode;
  status: 'pending' | 'running' | 'finished' | 'aborted' | 'failed';
  startedAt?: string;
  endedAt?: string;
  durationSec?: number;
  targetVUs: number;
  totalRequests: number;
  peakRps: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  errorRatePct: number;
  slaPassed: boolean;
  slaViolations: string[];
  resourcesBefore?: SystemResourceUsage;
  resourcesAfter?: SystemResourceUsage;
  metricsHistory: MetricSnapshot[];
  logs: RequestLogSample[];
  breakpointVerdict?: BreakpointVerdict;
  targetInfraBaseline?: TargetServerTelemetry;
  targetInfraPeak?: TargetServerTelemetry;
  totalAssertionsPassed?: number;
  totalAssertionsFailed?: number;
  endpointStats?: EndpointLatencySummary[];
  aggregatedStats?: EndpointLatencySummary;
}

export interface SystemEnvironmentStatus {
  nodeVersion: string;
  pythonVersion: string | null;
  k6Installed: boolean;
  k6Version: string | null;
  locustInstalled: boolean;
  locustVersion: string | null;
  dockerInstalled: boolean;
  dockerVersion: string | null;
  activeRunnerMode: RunnerMode;
}

export interface SavedScriptEntry {
  id: string;
  scenarioId: string;
  name: string;
  description?: string;
  engine: EngineType;
  runnerMode: RunnerMode;
  flowType: FlowType;
  traffic: TrafficShapingConfig;
  sla: SLACriteria;
  failFast: boolean;
  steps: TestStep[];
  dataFeeder?: DataFeederConfig;
  infraMonitoring?: InfrastructureMonitoringConfig;
  k6Code: string;
  locustCode: string;
  origin: 'created' | 'executed' | 'manual';
  runCount: number;
  lastRunAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type IncidentFlagType =
  | 'HIGH_P95'
  | 'HIGH_AVG'
  | 'LOW_RPS'
  | 'HIGH_ERROR'
  | 'ABORTED'
  | 'SLA_FAILED';

export interface IncidentQueueItem {
  executionId: string;
  scenarioId: string;
  scenarioName: string;
  engine: EngineType;
  runnerMode: RunnerMode;
  status: TestExecution['status'];
  startedAt?: string;
  endedAt?: string;
  durationSec: number;
  targetVUs: number;
  totalRequests: number;
  peakRps: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  errorRatePct: number;
  slaPassed: boolean;
  slaViolations: string[];
  flags: IncidentFlagType[];
  severity: 'critical' | 'warning' | 'healthy';
  healthScore: number;
  targetEndpoint?: string;
}

export interface ReportLogSampleEvidence {
  stepName: string;
  method: HttpMethod;
  url: string;
  statusCode: number;
  durationMs: number;
  timestamp: string;
  headers: Record<string, string>;
  bodySnippet?: string;
  bodyLength?: number;
  errorMessage?: string;
}

export interface ReportTimelineCheckpoint {
  elapsed: string;
  elapsedSec: number;
  vus: number;
  rps: number;
  avgMs: number;
  minMs: number;
  maxMs: number;
  p95Ms: number;
  errorCount: number;
  observation: string;
}

export interface TechnicalDiagnosticReport {
  execution: {
    id: string;
    scenarioId: string;
    scenarioName: string;
    engine: EngineType;
    runnerMode: RunnerMode;
    status: TestExecution['status'];
    startedAt?: string;
    endedAt?: string;
    durationSec: number;
    targetVUs: number;
    totalRequests: number;
    peakRps: number;
    avgRps: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    maxLatencyMs: number;
    minLatencyMs: number;
    errorRatePct: number;
    slaPassed: boolean;
    slaViolations: string[];
    targetHost: string;
    targetEndpoint: string;
    flags: IncidentFlagType[];
    severity: 'critical' | 'warning' | 'healthy';
    healthScore: number;
  };
  slaTargets: {
    maxAvgLatencyMs: number;
    maxP95LatencyMs: number;
    maxErrorRatePct: number;
    minExpectedRps: number;
  };
  baselineComparison?: {
    executionId: string;
    scenarioName: string;
    startedAt?: string;
    status: TestExecution['status'];
    targetVUs: number;
    totalRequests: number;
    peakRps: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    errorRatePct: number;
    latencyDeltaPct: number;
    rpsDeltaPct: number;
    summaryNote: string;
  };
  queueingAnalysis: {
    pattern: 'linear_queueing' | 'throughput_ceiling' | 'error_collapse' | 'cold_start' | 'healthy';
    patternLabel: string;
    slopeMsPerVu: number;
    rpsCeilingRange: [number, number];
    kneePointVUs: number | null;
    kneePointElapsed: string | null;
    firstErrorVUs: number | null;
    firstErrorElapsed: string | null;
    summaryText: string;
  };
  stepIsolation: Array<{
    stepName: string;
    method: string;
    url: string;
    isSetupStep: boolean;
    sampleCount: number;
    avgMs: number;
    maxMs: number;
    errorCount: number;
  }>;
  timelineSamples: ReportTimelineCheckpoint[];
  chartPoints: Array<{
    elapsed: string;
    elapsedSec: number;
    vus: number;
    rps: number;
    avgMs: number;
    p95Ms: number;
    errorCount: number;
  }>;
  evidence: {
    slowestSuccessSample?: ReportLogSampleEvidence;
    firstErrorSample?: ReportLogSampleEvidence;
    cacheStatus: string;
    headerInsights: string[];
    errorBreakdown: Record<string, number>;
  };
  rootCauses: Array<{
    title: string;
    category: 'throughput' | 'caching' | 'database' | 'network' | 'auth';
    detail: string;
  }>;
  recommendations: Array<{
    priority: 'P0' | 'P1' | 'P2';
    priorityLabel: string;
    area: string;
    detail: string;
    expectedImpact: string;
  }>;
  acceptanceCriteria: {
    targetVUsSteps: string;
    maxP95Ms: number;
    maxErrorRatePct: number;
  };
  targetServerSpec?: {
    environment: string;
    vcpu: number;
    ramGb: number;
    recommendedSafeVUs: number;
    calibratedVUsSteps: string;
    capacityNote: string;
  };
  qaNotes?: string;
  generatedAt: string;
}

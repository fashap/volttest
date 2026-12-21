import {
  TestScenario,
  TestExecution,
  SystemEnvironmentStatus,
  SystemResourceUsage,
  SavedScriptEntry,
  IncidentQueueItem,
  TechnicalDiagnosticReport,
} from '../types';

const API_BASE = '/api';

export async function getScenarios(): Promise<TestScenario[]> {
  const res = await fetch(`${API_BASE}/scenarios`);
  if (!res.ok) throw new Error('Failed to fetch scenarios');
  return res.json();
}

export async function saveScenario(scenario: Partial<TestScenario>): Promise<TestScenario> {
  const isUpdate = !!scenario.id;
  const url = isUpdate ? `${API_BASE}/scenarios/${scenario.id}` : `${API_BASE}/scenarios`;
  const method = isUpdate ? 'PUT' : 'POST';

  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(scenario),
  });
  if (!res.ok) throw new Error('Failed to save scenario');
  return res.json();
}

export async function createScenario(scenario: Omit<TestScenario, 'id' | 'createdAt' | 'updatedAt'>): Promise<TestScenario> {
  const res = await fetch(`${API_BASE}/scenarios`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(scenario),
  });
  if (!res.ok) throw new Error('Failed to create scenario');
  return res.json();
}

export async function deleteScenario(id: string): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/scenarios/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete scenario');
  return res.json();
}

export async function startTest(scenario: TestScenario): Promise<TestExecution> {
  const res = await fetch(`${API_BASE}/tests/start`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(scenario),
  });
  if (!res.ok) throw new Error('Failed to start test');
  return res.json();
}

export async function abortTest(executionId: string, reason?: string): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/tests/${executionId}/abort`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) throw new Error('Failed to abort test');
  return res.json();
}

export async function scaleVUs(
  executionId: string,
  params: { targetVUs?: number; delta?: number; spikeSec?: number },
): Promise<{ success: boolean; currentVUs: number }> {
  const res = await fetch(`${API_BASE}/tests/${executionId}/scale`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  if (!res.ok) throw new Error('Failed to scale VUs');
  return res.json();
}

export async function getActiveTest(): Promise<{ execution: TestExecution | null }> {
  const res = await fetch(`${API_BASE}/tests/active`);
  if (!res.ok) throw new Error('Failed to fetch active test');
  return res.json();
}

export async function getHistory(): Promise<TestExecution[]> {
  const res = await fetch(`${API_BASE}/tests/history`);
  if (!res.ok) throw new Error('Failed to fetch history');
  return res.json();
}

export async function getExecutionById(id: string): Promise<TestExecution> {
  const res = await fetch(`${API_BASE}/tests/history/${id}`);
  if (!res.ok) throw new Error('Failed to fetch execution detail');
  return res.json();
}

export async function replayRequest(data: {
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
  const res = await fetch(`${API_BASE}/tests/replay`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to replay request');
  return res.json();
}

export async function getEnvironmentStatus(): Promise<SystemEnvironmentStatus> {
  const res = await fetch(`${API_BASE}/system/environment`);
  if (!res.ok) throw new Error('Failed to fetch system environment');
  return res.json();
}

export async function getSystemResources(): Promise<SystemResourceUsage> {
  const res = await fetch(`${API_BASE}/system/resources`);
  if (!res.ok) throw new Error('Failed to fetch system resources');
  return res.json();
}

// ----------------------------------------------------
// Scheduler & CI/CD APIs
// ----------------------------------------------------

export async function getSchedules() {
  const res = await fetch(`${API_BASE}/schedules`);
  if (!res.ok) throw new Error('Failed to fetch schedules');
  return res.json();
}

export async function createSchedule(data: {
  name: string;
  scenarioId: string;
  cronExpression: string;
  notifyTelegram?: boolean;
}) {
  const res = await fetch(`${API_BASE}/schedules`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('Failed to create schedule');
  return res.json();
}

export async function updateSchedule(id: string, updates: any) {
  const res = await fetch(`${API_BASE}/schedules/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error('Failed to update schedule');
  return res.json();
}

export async function toggleSchedule(id: string) {
  const res = await fetch(`${API_BASE}/schedules/${id}/toggle`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to toggle schedule');
  return res.json();
}

export async function deleteSchedule(id: string): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/schedules/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete schedule');
  return res.json();
}

export async function runScheduleNow(id: string) {
  const res = await fetch(`${API_BASE}/schedules/${id}/run`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to trigger schedule execution');
  return res.json();
}

export async function triggerWebhook(scenarioId: string, caller = 'Manual CI/CD Webhook') {
  const res = await fetch(`${API_BASE}/tests/trigger/${scenarioId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ caller }),
  });
  if (!res.ok) throw new Error('Failed to trigger webhook');
  return res.json();
}

// ----------------------------------------------------
// Telegram Notification APIs
// ----------------------------------------------------

export async function testTelegramConnection(chatId?: string): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/telegram/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chatId }),
  });
  if (!res.ok) throw new Error('Failed to test Telegram connection');
  return res.json();
}

export async function sendTelegramReport(executionId: string, chatId?: string): Promise<{ success: boolean; message: string }> {
  const res = await fetch(`${API_BASE}/telegram/report/${executionId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chatId }),
  });
  if (!res.ok) throw new Error('Failed to send Telegram report');
  return res.json();
}

// ----------------------------------------------------
// Chaos & Mock API Services
// ----------------------------------------------------

export async function getChaosConfig() {
  const res = await fetch(`${API_BASE}/chaos/config`);
  if (!res.ok) throw new Error('Failed to fetch chaos config');
  return res.json();
}

export async function updateChaosConfig(config: any) {
  const res = await fetch(`${API_BASE}/chaos/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error('Failed to update chaos config');
  return res.json();
}

export async function addMockEndpoint(endpoint: any) {
  const res = await fetch(`${API_BASE}/chaos/mock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(endpoint),
  });
  if (!res.ok) throw new Error('Failed to add mock endpoint');
  return res.json();
}

export async function deleteMockEndpoint(id: string) {
  const res = await fetch(`${API_BASE}/chaos/mock/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete mock endpoint');
  return res.json();
}

// ----------------------------------------------------
// Cluster & Workers API Services
// ----------------------------------------------------

export async function getClusterNodes() {
  const res = await fetch(`${API_BASE}/cluster/nodes`);
  if (!res.ok) throw new Error('Failed to fetch cluster nodes');
  return res.json();
}

export async function getClusterSummary() {
  const res = await fetch(`${API_BASE}/cluster/summary`);
  if (!res.ok) throw new Error('Failed to fetch cluster summary');
  return res.json();
}

export async function toggleClusterNode(id: string) {
  const res = await fetch(`${API_BASE}/cluster/nodes/${id}/toggle`, {
    method: 'POST',
  });
  if (!res.ok) throw new Error('Failed to toggle cluster node');
  return res.json();
}

export async function addClusterNode(node: any) {
  const res = await fetch(`${API_BASE}/cluster/nodes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(node),
  });
  if (!res.ok) throw new Error('Failed to add cluster node');
  return res.json();
}

export async function deleteClusterNode(id: string) {
  const res = await fetch(`${API_BASE}/cluster/nodes/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete cluster node');
  return res.json();
}

export async function updateClusterStrategy(strategy: string) {
  const res = await fetch(`${API_BASE}/cluster/strategy`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ strategy }),
  });
  if (!res.ok) throw new Error('Failed to update strategy');
  return res.json();
}

export async function testPrometheusExporter(url: string): Promise<{
  success: boolean;
  exporterType: string;
  metricsCount?: number;
  sampleMetrics?: Record<string, number | string>;
  error?: string;
}> {
  const res = await fetch(`${API_BASE}/system/test-exporter`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  if (!res.ok) throw new Error('Gagal menghubungi metrics exporter');
  return res.json();
}

// ----------------------------------------------------
// Saved Script Library API Services
// ----------------------------------------------------

export async function getSavedScripts(): Promise<SavedScriptEntry[]> {
  const res = await fetch(`${API_BASE}/scripts`);
  if (!res.ok) throw new Error('Failed to fetch saved scripts');
  return res.json();
}

export async function saveScriptToLibrary(scenario: TestScenario): Promise<SavedScriptEntry> {
  const res = await fetch(`${API_BASE}/scripts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(scenario),
  });
  if (!res.ok) throw new Error('Failed to save script to library');
  return res.json();
}

export async function deleteSavedScript(id: string): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/scripts/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete saved script');
  return res.json();
}

// ----------------------------------------------------
// SLA Incident Analyzer & PDF Report APIs
// ----------------------------------------------------

export async function getIncidentReports(minRps = 0): Promise<IncidentQueueItem[]> {
  const res = await fetch(`${API_BASE}/reports/incidents?minRps=${encodeURIComponent(minRps)}`);
  if (!res.ok) throw new Error('Failed to fetch incident reports');
  return res.json();
}

export async function analyzeIncident(
  executionId: string,
  options?: {
    baselineId?: string;
    qaNotes?: string;
    minRps?: number;
    serverVcpu?: number;
    serverRamGb?: number;
    envName?: string;
  },
): Promise<TechnicalDiagnosticReport> {
  const res = await fetch(`${API_BASE}/reports/analyze/${encodeURIComponent(executionId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options || {}),
  });
  if (!res.ok) throw new Error('Failed to analyze execution report');
  return res.json();
}

export async function downloadIncidentPdf(options: {
  executionId: string;
  baselineId?: string;
  qaNotes?: string;
  minRps?: number;
  serverVcpu?: number;
  serverRamGb?: number;
  envName?: string;
}): Promise<{ blob: Blob; fileName: string }> {
  const res = await fetch(`${API_BASE}/reports/export-pdf`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options),
  });
  if (!res.ok) {
    let errText = 'Gagal membuat file PDF';
    try {
      const errJson = await res.json();
      if (errJson?.message) errText = errJson.message;
    } catch {
      // ignore
    }
    throw new Error(errText);
  }
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const fileName = match?.[1] || `Volttest_Incident_Report_${options.executionId.slice(0, 8)}.pdf`;
  const blob = await res.blob();
  return { blob, fileName };
}




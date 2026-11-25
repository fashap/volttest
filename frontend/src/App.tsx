import React, { useState, useEffect } from 'react';
import { Sidebar } from './components/Sidebar';
import { TopHeader } from './components/TopHeader';
import { WorkspacePage } from './pages/WorkspacePage';
import { MonitoringPage } from './pages/MonitoringPage';
import { LogDebuggerPage } from './pages/LogDebuggerPage';
import { BenchmarkPage } from './pages/BenchmarkPage';
import { EnvironmentPage } from './pages/EnvironmentPage';
import { SchedulerPage } from './pages/SchedulerPage';
import { ChaosSandboxPage } from './pages/ChaosSandboxPage';
import { ClusterWorkersPage } from './pages/ClusterWorkersPage';

import {
  TestScenario,
  TestExecution,
  MetricSnapshot,
  RequestLogSample,
} from './types';
import * as api from './services/api';
import { getSocket } from './services/socket';

const DEFAULT_SCENARIO: TestScenario = {
  id: 'default-ecommerce-flow',
  name: 'E-Commerce Chained Transaction (Auth -> Cart -> Checkout)',
  description: 'End-to-end user checkout journey extracting JWT token and injecting into order step.',
  engine: 'k6',
  runnerMode: 'native',
  flowType: 'chained',
  traffic: {
    type: 'ramp_up',
    targetVUs: 50,
    durationSec: 45,
    rampUpSec: 15,
  },
  sla: {
    maxAvgLatencyMs: 600,
    maxP90LatencyMs: 800,
    maxP95LatencyMs: 1000,
    maxErrorRatePct: 2.0,
    circuitBreaker5xxPct: 40.0,
  },
  failFast: true,
  steps: [
    {
      id: 'step-1',
      name: '1. User Authentication',
      method: 'POST',
      url: 'https://httpbin.org/post',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: 'performance_tester',
        password: 'secret_password_123',
      }, null, 2),
      pacingSec: 1,
      extractors: [
        {
          id: 'ext-1',
          source: 'body_json',
          expression: 'json.username',
          variableName: 'auth_user',
        },
      ],
      assertions: [
        {
          id: 'ast-1',
          type: 'status_code',
          operator: 'equals',
          expectedValue: '200',
        },
      ],
    },
    {
      id: 'step-2',
      name: '2. Get Product Catalog & Inventory',
      method: 'GET',
      url: 'https://httpbin.org/get?user={{auth_user}}&category=electronics',
      headers: {
        'Accept': 'application/json',
        'Authorization': 'Bearer sample-token-{{auth_user}}',
      },
      pacingSec: 1,
    },
  ],
};

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('workspace');
  const [scenarios, setScenarios] = useState<TestScenario[]>([DEFAULT_SCENARIO]);
  const [activeScenario, setActiveScenario] = useState<TestScenario>(DEFAULT_SCENARIO);
  const [backendError, setBackendError] = useState<string | null>(null);

  const [activeExecution, setActiveExecution] = useState<TestExecution | null>(null);
  const [metrics, setMetrics] = useState<MetricSnapshot[]>([]);
  const [sampledLogs, setSampledLogs] = useState<RequestLogSample[]>([]);
  const [rawConsoleLogs, setRawConsoleLogs] = useState<string[]>([]);
  const [executionHistory, setExecutionHistory] = useState<TestExecution[]>([]);

  const [isLaunching, setIsLaunching] = useState(false);
  const [isAborting, setIsAborting] = useState(false);

  // Collapsible sidebar state (persisted in localStorage)
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('volttest_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('volttest_sidebar_collapsed', String(sidebarCollapsed));
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);

  // Load scenarios & history on mount
  useEffect(() => {
    const initData = async () => {
      try {
        const scenarioList = await api.getScenarios();
        if (Array.isArray(scenarioList) && scenarioList.length > 0) {
          setScenarios(scenarioList);
          setActiveScenario(scenarioList[0]);
          setBackendError(null);
        } else {
          setScenarios([DEFAULT_SCENARIO]);
          setActiveScenario(DEFAULT_SCENARIO);
        }

        const hist = await api.getHistory();
        setExecutionHistory(hist);
      } catch (err: any) {
        console.warn('Backend API connection note (using default fallback scenario):', err.message);
        setBackendError('Backend API (Port 3002) sedang memuat atau belum terhubung. Menggunakan mode skenario lokal.');
      }
    };
    initData();
  }, []);

  // Setup WebSocket listeners
  useEffect(() => {
    const socket = getSocket();

    socket.on('connect', () => {
      console.log('Connected to WebSocket Gateway');
    });

    socket.on('metrics:tick', (data: { executionId: string } & MetricSnapshot) => {
      setMetrics((prev) => [...prev, data]);
      setActiveExecution((prev) => {
        if (!prev) return prev;
        const newTotalReq = prev.totalRequests + data.rps;
        const newPeakRps = Math.max(prev.peakRps, data.rps);
        return {
          ...prev,
          totalRequests: newTotalReq,
          peakRps: newPeakRps,
        };
      });
    });

    socket.on('test:status', (data: { executionId: string; status: TestExecution['status']; details?: any }) => {
      console.log('Test status changed:', data);
      setActiveExecution((prev) => {
        if (!prev) return prev;
        return { ...prev, status: data.status };
      });

      if (data.status === 'finished' || data.status === 'aborted') {
        // Refresh history
        api.getHistory().then(setExecutionHistory).catch(console.error);
      }
    });

    socket.on('test:sla', (data: { executionId: string; passed: boolean; violations: string[] }) => {
      setActiveExecution((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          slaPassed: data.passed,
          slaViolations: data.violations,
        };
      });
    });

    socket.on('log:sample', (log: RequestLogSample) => {
      setSampledLogs((prev) => [log, ...prev].slice(0, 300));
    });

    socket.on('test:stdout', (data: { executionId: string; line: string }) => {
      setRawConsoleLogs((prev) => [...prev, data.line].slice(-200));
    });

    return () => {
      socket.off('connect');
      socket.off('metrics:tick');
      socket.off('test:status');
      socket.off('test:sla');
      socket.off('log:sample');
      socket.off('test:stdout');
    };
  }, []);

  // Launch test handler
  const handleLaunchTest = async (scenarioToRun: TestScenario) => {
    setIsLaunching(true);
    setMetrics([]);
    setSampledLogs([]);
    setRawConsoleLogs([]);

    try {
      const execution = await api.startTest(scenarioToRun);
      setActiveExecution(execution);
      setActiveTab('monitoring'); // Automatically transition to live monitoring
    } catch (err: any) {
      alert(`Error launching test: ${err.message}`);
    } finally {
      setIsLaunching(false);
    }
  };

  // Abort test handler
  const handleAbortTest = async () => {
    if (!activeExecution) return;
    setIsAborting(true);
    try {
      await api.abortTest(activeExecution.id, 'User manually initiated emergency abort');
    } catch (err: any) {
      alert(`Error aborting test: ${err.message}`);
    } finally {
      setIsAborting(false);
    }
  };

  // Save scenario handler
  const handleSaveScenario = async (scenarioToSave: TestScenario) => {
    try {
      const saved = await api.saveScenario(scenarioToSave);
      setScenarios((prev) => {
        const exists = prev.some((s) => s.id === saved.id);
        if (exists) {
          return prev.map((s) => (s.id === saved.id ? saved : s));
        }
        return [saved, ...prev];
      });
      setActiveScenario(saved);
      return saved;
    } catch (err: any) {
      alert(`Error saving scenario: ${err.message}`);
    }
  };

  // Create scenario handler
  const handleCreateScenario = async (newScenarioData: Omit<TestScenario, 'id' | 'createdAt' | 'updatedAt'>) => {
    try {
      const created = await api.createScenario(newScenarioData);
      setScenarios((prev) => [created, ...prev]);
      setActiveScenario(created);
      return created;
    } catch (err: any) {
      alert(`Error creating scenario: ${err.message}`);
    }
  };

  // Delete scenario handler
  const handleDeleteScenario = async (scenarioId: string) => {
    try {
      await api.deleteScenario(scenarioId);
      setScenarios((prev) => {
        const remaining = prev.filter((s) => s.id !== scenarioId);
        if (activeScenario?.id === scenarioId && remaining.length > 0) {
          setActiveScenario(remaining[0]);
        }
        return remaining;
      });
    } catch (err: any) {
      alert(`Error deleting scenario: ${err.message}`);
    }
  };

  const isRunning = activeExecution?.status === 'running';

  return (
    <div className="min-h-screen bg-[#141721] text-slate-200 flex flex-row font-sans">
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isRunning={isRunning}
        engine={activeScenario?.engine || 'k6'}
        runnerMode={activeScenario?.runnerMode || 'native'}
        isCollapsed={sidebarCollapsed}
        setIsCollapsed={setSidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        setMobileOpen={setMobileMenuOpen}
      />

      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <TopHeader
          activeTab={activeTab}
          isRunning={isRunning}
          engine={activeScenario?.engine || 'k6'}
          runnerMode={activeScenario?.runnerMode || 'native'}
          isCollapsed={sidebarCollapsed}
          onToggleCollapse={() => {
            setSidebarCollapsed((prev) => {
              const next = !prev;
              setTimeout(() => window.dispatchEvent(new Event('resize')), 310);
              return next;
            });
          }}
          onOpenMobile={() => setMobileMenuOpen(true)}
          activeScenarioName={activeScenario?.name}
        />

        <main className="flex-1 pb-16">
        {backendError && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
              <span>{backendError}</span>
            </div>
            <button
              onClick={() => {
                api.getScenarios().then((list) => {
                  if (list.length > 0) {
                    setScenarios(list);
                    setActiveScenario(list[0]);
                    setBackendError(null);
                  }
                }).catch(() => {});
              }}
              className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-semibold text-[11px] transition-all"
            >
              Hubungkan Ulang
            </button>
          </div>
        )}

        {activeTab === 'workspace' && (
          <WorkspacePage
            scenarios={scenarios}
            activeScenario={activeScenario}
            setActiveScenario={setActiveScenario}
            onSaveScenario={handleSaveScenario}
            onCreateScenario={handleCreateScenario}
            onDeleteScenario={handleDeleteScenario}
            onLaunchTest={handleLaunchTest}
            isLaunching={isLaunching}
          />
        )}

        {activeTab === 'monitoring' && (
          <MonitoringPage
            activeExecution={activeExecution}
            metrics={metrics}
            rawLogs={rawConsoleLogs}
            onAbortTest={handleAbortTest}
            isAborting={isAborting}
            scenario={activeScenario}
          />
        )}

        {activeTab === 'logs' && (
          <LogDebuggerPage
            history={executionHistory}
            logs={sampledLogs}
            selectedExecution={activeExecution}
            onSelectExecution={(exec) => {
              setActiveExecution(exec);
              setMetrics(exec.metricsHistory || []);
              setSampledLogs(exec.logs || []);
              setActiveTab('monitoring');
            }}
          />
        )}

        {activeTab === 'benchmark' && <BenchmarkPage history={executionHistory} />}

        {activeTab === 'chaos' && <ChaosSandboxPage />}

        {activeTab === 'cluster' && <ClusterWorkersPage />}

        {activeTab === 'scheduler' && (
          <SchedulerPage
            scenarios={scenarios}
            onTriggerTest={(scenario) => {
              setActiveScenario(scenario);
              handleLaunchTest(scenario);
            }}
          />
        )}

        {activeTab === 'environment' && <EnvironmentPage />}

      </main>

      {/* Footer */}
      <footer className="border-t border-[#263045] bg-[#141721] py-4 text-center text-xs text-slate-500 print:hidden no-print">
        Volttest Platform • Peak Resilience • Built with NestJS, Vite, React & Apache ECharts • Dual Native/Docker Runner
      </footer>
      </div>
    </div>
  );
};

export default App;

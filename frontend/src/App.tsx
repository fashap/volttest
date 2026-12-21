import React, { useState, useEffect, useRef, useCallback } from 'react';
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
import { ScriptLibraryPage } from './pages/ScriptLibraryPage';
import { IncidentReportPage } from './pages/IncidentReportPage';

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
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [scenarios, setScenarios] = useState<TestScenario[]>([DEFAULT_SCENARIO]);
  const [activeScenario, setActiveScenarioState] = useState<TestScenario>(DEFAULT_SCENARIO);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const isHydratedRef = useRef(false);
  const lastSavedJsonRef = useRef<string>('');
  const activeScenarioRef = useRef<TestScenario>(DEFAULT_SCENARIO);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const DRAFT_STORAGE_KEY = 'volttest_scenario_drafts';
  const ACTIVE_ID_STORAGE_KEY = 'volttest_active_scenario_id';

  const readDraftsMap = (): Record<string, { scenario: TestScenario; savedAt: number }> => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  };

  const writeDraftToStorage = (scenario: TestScenario) => {
    try {
      localStorage.setItem(ACTIVE_ID_STORAGE_KEY, scenario.id);
      const drafts = readDraftsMap();
      drafts[scenario.id] = { scenario, savedAt: Date.now() };
      localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(drafts));
    } catch {
      // ignore quota errors
    }
  };

  const clearDraftFromStorage = (scenarioId: string) => {
    try {
      const drafts = readDraftsMap();
      if (drafts[scenarioId]) {
        delete drafts[scenarioId];
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(drafts));
      }
    } catch {
      // ignore
    }
  };

  const serializeScenarioContent = (s: TestScenario) => {
    const { updatedAt, createdAt, ...rest } = s;
    return JSON.stringify(rest);
  };

  const setActiveScenario = useCallback((next: TestScenario) => {
    const prev = activeScenarioRef.current;
    if (prev && next.id !== prev.id && isHydratedRef.current) {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
        const prevToFlush = prev;
        api.saveScenario(prevToFlush).then((saved) => {
          clearDraftFromStorage(saved.id);
          setScenarios((list) => list.map((s) => (s.id === saved.id ? saved : s)));
        }).catch(() => {});
      }
      const drafts = readDraftsMap();
      if (!drafts[next.id]) {
        lastSavedJsonRef.current = serializeScenarioContent(next);
      }
    }
    activeScenarioRef.current = next;
    setActiveScenarioState(next);
    try {
      localStorage.setItem(ACTIVE_ID_STORAGE_KEY, next.id);
    } catch {
      // ignore
    }
  }, []);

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

  // Load scenarios & history on mount (merging any unsynced local drafts & remembering active scenario)
  useEffect(() => {
    const initData = async () => {
      const drafts = readDraftsMap();
      const lastActiveId = (() => {
        try {
          return localStorage.getItem(ACTIVE_ID_STORAGE_KEY);
        } catch {
          return null;
        }
      })();

      try {
        const scenarioList = await api.getScenarios();
        let mergedList: TestScenario[] =
          Array.isArray(scenarioList) && scenarioList.length > 0
            ? scenarioList
            : [DEFAULT_SCENARIO];

        const draftsToSync: TestScenario[] = [];
        mergedList = mergedList.map((srv) => {
          const draftEntry = drafts[srv.id];
          if (draftEntry?.scenario) {
            const srvTime = srv.updatedAt ? new Date(srv.updatedAt).getTime() : 0;
            if (draftEntry.savedAt > srvTime) {
              draftsToSync.push(draftEntry.scenario);
              return draftEntry.scenario;
            }
          }
          return srv;
        });

        const selected =
          (lastActiveId && mergedList.find((s) => s.id === lastActiveId)) ||
          mergedList[0];

        setScenarios(mergedList);
        activeScenarioRef.current = selected;
        setActiveScenarioState(selected);
        lastSavedJsonRef.current = serializeScenarioContent(selected);
        isHydratedRef.current = true;
        setBackendError(null);

        // Silently sync any newer local drafts back to backend disk storage
        for (const d of draftsToSync) {
          api.saveScenario(d).then((saved) => {
            clearDraftFromStorage(saved.id);
            if (activeScenarioRef.current.id === saved.id) {
              lastSavedJsonRef.current = serializeScenarioContent(saved);
            }
          }).catch(() => {});
        }

        const hist = await api.getHistory();
        setExecutionHistory(hist);
      } catch (err: any) {
        console.warn('Backend API connection note (using local draft/default fallback scenario):', err.message);
        const draftValues = Object.values(drafts).map((d) => d.scenario);
        const fallbackList = draftValues.length > 0 ? draftValues : [DEFAULT_SCENARIO];
        const selected =
          (lastActiveId && fallbackList.find((s) => s.id === lastActiveId)) ||
          fallbackList[0];
        setScenarios(fallbackList);
        activeScenarioRef.current = selected;
        setActiveScenarioState(selected);
        lastSavedJsonRef.current = serializeScenarioContent(selected);
        isHydratedRef.current = true;
        setBackendError('Backend API (Port 3002) sedang memuat atau belum terhubung. Menggunakan mode skenario lokal.');
      }
    };
    initData();
  }, []);

  // Immediate localStorage draft backup + debounced backend auto-save on every scenario edit
  useEffect(() => {
    if (!isHydratedRef.current || !activeScenario) return;

    const currentJson = serializeScenarioContent(activeScenario);
    if (currentJson === lastSavedJsonRef.current) return;

    // 1. Immediately keep localStorage draft & scenario dropdown in sync so even instant refresh preserves all steps/payloads
    writeDraftToStorage(activeScenario);
    setScenarios((prev) =>
      prev.map((s) => (s.id === activeScenario.id ? activeScenario : s)),
    );

    // 2. Debounce auto-save to backend (saved_scenarios.json)
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }

    const snapshotToSave = activeScenario;
    const snapshotJson = currentJson;
    setAutoSaveStatus('saving');

    autoSaveTimerRef.current = setTimeout(async () => {
      try {
        const saved = await api.saveScenario(snapshotToSave);
        lastSavedJsonRef.current = serializeScenarioContent(saved);
        clearDraftFromStorage(saved.id);
        setScenarios((prev) =>
          prev.map((s) =>
            s.id === saved.id && serializeScenarioContent(activeScenarioRef.current) === snapshotJson
              ? saved
              : s,
          ),
        );
        setAutoSaveStatus('saved');
      } catch {
        // Draft remains safely stored in localStorage
        setAutoSaveStatus('idle');
      }
    }, 800);

    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [activeScenario]);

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
        const hasValidLat = data.rps > 0 && ((data.latency?.p95 || 0) > 0 || (data.latency?.avg || 0) > 0);
        return {
          ...prev,
          totalRequests: newTotalReq,
          peakRps: newPeakRps,
          avgLatencyMs: hasValidLat ? data.latency.avg : prev.avgLatencyMs,
          p95LatencyMs: hasValidLat ? data.latency.p95 : prev.p95LatencyMs,
        };
      });
    });

    socket.on('test:status', (data: { executionId: string; status: TestExecution['status']; details?: any }) => {
      console.log('Test status changed:', data);
      setActiveExecution((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          status: data.status,
          ...(data.details?.breakpointVerdict ? { breakpointVerdict: data.details.breakpointVerdict } : {}),
          ...(data.details?.endpointStats ? { endpointStats: data.details.endpointStats } : {}),
          ...(data.details?.aggregatedStats ? { aggregatedStats: data.details.aggregatedStats } : {}),
          ...(typeof data.details?.avgLatencyMs === 'number' ? { avgLatencyMs: data.details.avgLatencyMs } : {}),
          ...(typeof data.details?.p95LatencyMs === 'number' ? { p95LatencyMs: data.details.p95LatencyMs } : {}),
        };
      });

      if (data.status === 'finished' || data.status === 'aborted' || data.status === 'failed') {
        // Refresh full execution summary & history
        api.getExecutionById(data.executionId)
          .then((fullExec) => {
            setActiveExecution((prev) => (prev && prev.id === fullExec.id ? fullExec : prev));
          })
          .catch(() => {});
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

  // Launch test handler (auto-saves scenario first so tested endpoints/payloads are always persisted)
  const handleLaunchTest = async (scenarioToRun: TestScenario) => {
    setIsLaunching(true);
    setMetrics([]);
    setSampledLogs([]);
    setRawConsoleLogs([]);

    try {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
      api.saveScenario(scenarioToRun).then((saved) => {
        lastSavedJsonRef.current = serializeScenarioContent(saved);
        clearDraftFromStorage(saved.id);
        setScenarios((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
        setAutoSaveStatus('saved');
      }).catch(() => {});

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
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
      const saved = await api.saveScenario(scenarioToSave);
      lastSavedJsonRef.current = serializeScenarioContent(saved);
      clearDraftFromStorage(saved.id);
      setScenarios((prev) => {
        const exists = prev.some((s) => s.id === saved.id);
        if (exists) {
          return prev.map((s) => (s.id === saved.id ? saved : s));
        }
        return [saved, ...prev];
      });
      setActiveScenario(saved);
      setAutoSaveStatus('saved');
      return saved;
    } catch (err: any) {
      alert(`Error saving scenario: ${err.message}`);
    }
  };

  // Create scenario handler
  const handleCreateScenario = async (newScenarioData: Omit<TestScenario, 'id' | 'createdAt' | 'updatedAt'>) => {
    try {
      const created = await api.createScenario(newScenarioData);
      lastSavedJsonRef.current = serializeScenarioContent(created);
      setScenarios((prev) => [created, ...prev]);
      setActiveScenario(created);
      setAutoSaveStatus('saved');
      return created;
    } catch (err: any) {
      alert(`Error creating scenario: ${err.message}`);
    }
  };

  // Delete scenario handler
  const handleDeleteScenario = async (scenarioId: string) => {
    try {
      await api.deleteScenario(scenarioId);
      clearDraftFromStorage(scenarioId);
      setScenarios((prev) => {
        const remaining = prev.filter((s) => s.id !== scenarioId);
        if (activeScenario?.id === scenarioId && remaining.length > 0) {
          lastSavedJsonRef.current = serializeScenarioContent(remaining[0]);
          setActiveScenario(remaining[0]);
        }
        return remaining;
      });
    } catch (err: any) {
      alert(`Error deleting scenario: ${err.message}`);
    }
  };

  const isRunning = activeExecution?.status === 'running';
  const configuredMinRps = (() => {
    try {
      const saved = localStorage.getItem('volttest_incident_min_rps');
      if (saved !== null) {
        const parsed = Number(saved);
        if (Number.isFinite(parsed) && parsed >= 0) return parsed;
      }
    } catch {
      // ignore
    }
    return 0;
  })();
  const incidentCount = executionHistory.filter(
    (e) =>
      !e.slaPassed ||
      e.errorRatePct > 0 ||
      (configuredMinRps > 0 && e.targetVUs >= 20 && e.peakRps > 0 && e.peakRps < configuredMinRps),
  ).length;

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
        incidentCount={incidentCount}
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
            autoSaveStatus={autoSaveStatus}
          />
        )}

        {activeTab === 'scripts' && (
          <ScriptLibraryPage
            activeScenario={activeScenario}
            onLoadToWorkspace={(loadedScenario) => {
              setScenarios((prev) => {
                const exists = prev.some((s) => s.id === loadedScenario.id);
                return exists
                  ? prev.map((s) => (s.id === loadedScenario.id ? loadedScenario : s))
                  : [loadedScenario, ...prev];
              });
              setActiveScenario(loadedScenario);
              setActiveTab('workspace');
            }}
            onLaunchScript={(scriptScenario) => {
              setActiveScenario(scriptScenario);
              handleLaunchTest(scriptScenario);
            }}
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
            onOpenIncidentReport={(executionId) => {
              if (executionId) setSelectedIncidentId(executionId);
              setActiveTab('reports');
            }}
          />
        )}

        {activeTab === 'reports' && (
          <IncidentReportPage
            initialExecutionId={selectedIncidentId}
            history={executionHistory}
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

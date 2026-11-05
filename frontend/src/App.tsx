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

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<string>('workspace');
  const [scenarios, setScenarios] = useState<TestScenario[]>([]);
  const [activeScenario, setActiveScenario] = useState<TestScenario | null>(null);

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
        setScenarios(scenarioList);
        if (scenarioList.length > 0) {
          setActiveScenario(scenarioList[0]);
        }

        const hist = await api.getHistory();
        setExecutionHistory(hist);
      } catch (err) {
        console.error('Initialization error:', err);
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
        {activeTab === 'workspace' && activeScenario && (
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

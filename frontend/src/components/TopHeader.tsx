import React from 'react';
import {
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Gauge,
  Activity,
  Terminal,
  GitCompare,
  Calendar,
  Cpu,
  Layers,
  Flame,
  Globe,
  FileCode2,
  ShieldAlert,
} from 'lucide-react';

interface TopHeaderProps {
  activeTab: string;
  isRunning: boolean;
  engine: string;
  runnerMode: string;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onOpenMobile: () => void;
  activeScenarioName?: string;
}

const TAB_METADATA: Record<string, { label: string; icon: React.ComponentType<{ className?: string }> }> = {
  workspace: { label: 'Workspace & Scenario', icon: Gauge },
  scripts: { label: 'Script Library & Saved Scenarios', icon: FileCode2 },
  monitoring: { label: 'Live Telemetry & Monitoring', icon: Activity },
  reports: { label: 'SLA Breach & Incident Analyzer', icon: ShieldAlert },
  logs: { label: 'Log & Debugger', icon: Terminal },
  benchmark: { label: 'A/B Benchmark Comparison', icon: GitCompare },
  chaos: { label: 'Chaos Engineering & Sandbox', icon: Flame },
  cluster: { label: 'Distributed Cluster & Workers', icon: Globe },
  scheduler: { label: 'Automated Test Scheduler & CI/CD', icon: Calendar },
  environment: { label: 'Environment & Engine Info', icon: Cpu },
};

export const TopHeader: React.FC<TopHeaderProps> = ({
  activeTab,
  isRunning,
  engine,
  runnerMode,
  isCollapsed,
  onToggleCollapse,
  onOpenMobile,
  activeScenarioName,
}) => {
  const currentTab = TAB_METADATA[activeTab] || { label: 'Dashboard', icon: Gauge };
  const CurrentIcon = currentTab.icon;

  return (
    <header className="sticky top-0 z-30 h-16 bg-[#161a25]/90 backdrop-blur-md border-b border-[#263045] px-4 sm:px-6 flex items-center justify-between select-none print:hidden no-print">
      {/* Left Area: Sidebar Toggle & Page Title */}
      <div className="flex items-center space-x-3 sm:space-x-4 min-w-0">
        {/* Mobile Hamburger Button */}
        <button
          onClick={onOpenMobile}
          className="md:hidden p-2 rounded-xl bg-[#1a2030] border border-[#2a3348] text-slate-300 hover:text-white hover:bg-[#232b3f] transition-all"
          aria-label="Open mobile menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Desktop Sidebar Toggle Button */}
        <button
          onClick={onToggleCollapse}
          className="hidden md:flex p-2 rounded-xl bg-[#1a2030] border border-[#2a3348] text-slate-400 hover:text-white hover:bg-[#232b3f] transition-colors"
          title={isCollapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {isCollapsed ? (
            <PanelLeftOpen className="w-4 h-4 text-cyan-400" />
          ) : (
            <PanelLeftClose className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {/* Breadcrumb / Active Page Title */}
        <div className="flex items-center space-x-2.5 min-w-0">
          <div className="hidden sm:flex items-center space-x-2 text-xs text-slate-500 font-medium">
            <span>Volttest</span>
            <span className="text-slate-600">/</span>
          </div>

          <div className="flex items-center space-x-2 min-w-0">
            <CurrentIcon className="w-4 h-4 text-cyan-400 shrink-0" />
            <h1 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
              {currentTab.label}
            </h1>
          </div>

          {/* Active Scenario indicator badge if on workspace or monitoring */}
          {activeScenarioName && (activeTab === 'workspace' || activeTab === 'monitoring') && (
            <div className="hidden lg:flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-[#141721] border border-[#263045] text-xs text-slate-400 max-w-[220px] truncate">
              <Layers className="w-3 h-3 text-cyan-400 shrink-0" />
              <span className="truncate">{activeScenarioName}</span>
            </div>
          )}
        </div>
      </div>

      {/* Right Area: Engine Info & System Status Pill */}
      <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
        {/* Engine and Mode pill */}
        <div className="hidden sm:flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-[#1a2030] border border-[#2a3348] text-xs">
          <span className="text-slate-400">Engine:</span>
          <span className="font-bold text-slate-200 uppercase font-mono">{engine}</span>
          <span className="text-slate-600">•</span>
          <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 uppercase font-mono border border-slate-700">
            {runnerMode}
          </span>
        </div>

        {/* Execution Status Badge */}
        <div
          className={`flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold border ${
            isRunning
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 shadow-sm shadow-emerald-500/20'
              : 'bg-slate-800/80 text-slate-300 border-[#2a3348]'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
            }`}
          />
          <span>{isRunning ? 'RUNNING' : 'IDLE'}</span>
        </div>
      </div>
    </header>
  );
};


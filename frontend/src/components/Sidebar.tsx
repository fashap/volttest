import React, { useEffect } from 'react';
import {
  Gauge,
  Activity,
  Terminal,
  GitCompare,
  Calendar,
  Cpu,
  Flame,
  Globe,
  X,
  Zap,
  FileCode2,
  ShieldAlert,
} from 'lucide-react';
import volttestIcon from '../assets/volttest-icon.png';

export interface TabItem {
  id: string;
  label: string;
  fullLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  description?: string;
  alert?: boolean;
  badgeCount?: number;
}

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isRunning: boolean;
  engine: string;
  runnerMode: string;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  incidentCount?: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  isRunning,
  engine,
  runnerMode,
  isCollapsed,
  setIsCollapsed,
  mobileOpen,
  setMobileOpen,
  incidentCount = 0,
}) => {
  const tabs: TabItem[] = [
    { id: 'workspace', label: 'Workspace', fullLabel: 'Workspace & Scenario', icon: Gauge, description: 'Design & execute test scenarios' },
    { id: 'scripts', label: 'Scripts', fullLabel: 'Script Library', icon: FileCode2, description: 'Saved & executed test scripts' },
    { id: 'monitoring', label: 'Live Monitor', fullLabel: 'Live Monitoring', icon: Activity, alert: isRunning, description: 'Real-time telemetry & RPS' },
    { id: 'reports', label: 'SLA Reports', fullLabel: 'SLA & Incident Report', icon: ShieldAlert, badgeCount: incidentCount, description: 'Auto bottleneck diagnosis & PDF export' },
    { id: 'logs', label: 'Logs', fullLabel: 'Log & Debugger', icon: Terminal, description: 'Traces & Smart Root Cause' },
    { id: 'benchmark', label: 'Benchmark', fullLabel: 'A/B Benchmark', icon: GitCompare, description: 'Compare historical test runs' },
    { id: 'chaos', label: 'Chaos', fullLabel: 'Chaos & Sandbox', icon: Flame, description: 'Jitter injection & Mock API' },
    { id: 'cluster', label: 'Cluster', fullLabel: 'Cluster & Nodes', icon: Globe, description: 'Distributed load nodes & workers' },
    { id: 'scheduler', label: 'Scheduler', fullLabel: 'Scheduler & CI/CD', icon: Calendar, description: 'Automated crons & webhooks' },
    { id: 'environment', label: 'Environment', fullLabel: 'Environment', icon: Cpu, description: 'Host & engine status' },
  ];

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      // Trigger a window resize event so charts adapt smoothly
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 310);
      return next;
    });
  };

  const handleTabClick = (tabId: string) => {
    setActiveTab(tabId);
    setMobileOpen(false);
  };

  // Keyboard shortcut Ctrl+B or Cmd+B to toggle sidebar collapse
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleCollapse();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <>
      {/* Mobile Backdrop Overlay */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden animate-fadeIn"
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 md:sticky md:top-0 h-screen flex flex-col bg-[#161a25] border-r border-[#263045] transition-all duration-300 ease-in-out select-none print:hidden no-print shadow-2xl md:shadow-none ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        } ${isCollapsed ? 'md:w-[76px]' : 'md:w-64'} w-72`}
      >
        {/* Header / Brand Logo */}
        <div className="h-16 flex items-center justify-between px-3.5 border-b border-[#263045] shrink-0">
          <div
            onClick={() => handleTabClick('workspace')}
            className={`flex items-center space-x-3 cursor-pointer group min-w-0 ${
              isCollapsed ? 'md:mx-auto' : ''
            }`}
            title="Volttest Platform"
          >
            <div className="relative shrink-0">
              <img
                src={volttestIcon}
                alt="Volttest Logo"
                className="w-9 h-9 object-contain rounded-xl shadow-md shadow-cyan-500/20 border border-cyan-400/40 group-hover:scale-105 transition-transform"
              />
              {isRunning && (
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#161a25] animate-pulse" />
              )}
            </div>

            {/* Logo Text - Only visible when expanded */}
            <div
              className={`flex flex-col min-w-0 transition-opacity duration-200 ${
                isCollapsed ? 'md:hidden' : 'block'
              }`}
            >
              <span className="text-lg font-black tracking-tight text-white leading-none font-sans">
                Volttest
              </span>
              <span className="text-[9px] font-bold tracking-[0.2em] text-cyan-400 mt-1 uppercase leading-none font-sans truncate">
                Peak Resilience
              </span>
            </div>
          </div>

          {/* Mobile Close Button */}
          <button
            onClick={() => setMobileOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#232b3f] transition-colors"
            aria-label="Close menu"
          >
            <X className="w-5 h-5 text-slate-300" />
          </button>
        </div>

        {/* Navigation Items */}
        <div className="flex-1 py-4 px-2.5 space-y-1.5 overflow-y-auto overflow-x-hidden">
          {/* Section Category Header */}
          <div
            className={`text-[10px] uppercase font-bold tracking-wider text-slate-500 px-2 py-1 transition-opacity duration-200 ${
              isCollapsed ? 'md:hidden' : 'block'
            }`}
          >
            Main Menu
          </div>

          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <div key={tab.id} className="relative group">
                <button
                  onClick={() => handleTabClick(tab.id)}
                  className={`w-full flex items-center rounded-xl transition-all duration-150 ${
                    isCollapsed
                      ? 'md:justify-center md:px-0 md:py-2.5 px-3 py-2.5 justify-start space-x-3'
                      : 'px-3 py-2.5 justify-between space-x-3'
                  } ${
                    isActive
                      ? 'bg-brand-600 text-white shadow-lg shadow-brand-600/30 font-semibold'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-[#1f2637]'
                  }`}
                  aria-label={tab.fullLabel}
                >
                  {/* Icon & Label Container */}
                  <div className="flex items-center space-x-3 min-w-0">
                    <div className="relative shrink-0 flex items-center justify-center">
                      <Icon
                        className={`w-4 h-4 transition-transform group-hover:scale-110 ${
                          isActive ? 'text-white' : 'text-slate-400 group-hover:text-cyan-400'
                        }`}
                      />
                      {tab.alert && isCollapsed && (
                        <span className="hidden md:block absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-[#161a25] animate-pulse" />
                      )}
                      {!tab.alert && (tab.badgeCount || 0) > 0 && isCollapsed && (
                        <span className="hidden md:block absolute -top-1 -right-1 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-[#161a25]" />
                      )}
                    </div>

                    {/* Text Label (shown when expanded, or on mobile) */}
                    <div
                      className={`flex flex-col text-left truncate transition-opacity duration-200 ${
                        isCollapsed ? 'md:hidden' : 'block'
                      }`}
                    >
                      <span className="text-xs truncate">{tab.fullLabel}</span>
                    </div>
                  </div>

                  {/* Badges / Live alert in expanded mode */}
                  {tab.alert && (
                    <div
                      className={`shrink-0 transition-opacity duration-200 ${
                        isCollapsed ? 'md:hidden' : 'flex'
                      }`}
                    >
                      <span className="flex items-center space-x-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        <span>LIVE</span>
                      </span>
                    </div>
                  )}
                  {!tab.alert && (tab.badgeCount || 0) > 0 && (
                    <div
                      className={`shrink-0 transition-opacity duration-200 ${
                        isCollapsed ? 'md:hidden' : 'flex'
                      }`}
                    >
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30 font-mono">
                        {tab.badgeCount}
                      </span>
                    </div>
                  )}
                </button>

                {/* Floating Tooltip (Only on collapsed desktop mode) */}
                {isCollapsed && (
                  <div className="hidden md:group-hover:flex absolute left-full ml-3 top-1/2 -translate-y-1/2 z-50 pointer-events-none items-center animate-fadeIn">
                    <div className="bg-[#1e2333] border border-[#2e374d] text-white text-xs font-medium px-3 py-1.5 rounded-xl shadow-2xl whitespace-nowrap flex items-center space-x-2">
                      <span className="font-semibold">{tab.fullLabel}</span>
                      {tab.alert && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                          LIVE
                        </span>
                      )}
                      {!tab.alert && (tab.badgeCount || 0) > 0 && (
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                          {tab.badgeCount}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Sidebar Footer Area */}
        <div className="p-3 border-t border-[#263045] bg-[#141722]/80 shrink-0">
          {!isCollapsed ? (
            /* Expanded System Info Card */
            <div className="p-2.5 rounded-xl bg-[#1a2030] border border-[#263045] space-y-1.5 text-xs">
              <div className="flex items-center justify-between text-slate-400 text-[11px]">
                <span className="flex items-center space-x-1">
                  <Zap className="w-3 h-3 text-cyan-400" />
                  <span>Engine:</span>
                </span>
                <span className="font-bold text-slate-200 uppercase font-mono">{engine}</span>
              </div>
              <div className="flex items-center justify-between text-slate-400 text-[11px]">
                <span>Runner:</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 uppercase font-mono border border-slate-700">
                  {runnerMode}
                </span>
              </div>
            </div>
          ) : (
            /* Collapsed Footer (Minimal Status Dot) */
            <div className="hidden md:flex flex-col items-center py-1">
              <div className="relative group">
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center border cursor-help ${
                    isRunning
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                      : 'bg-slate-800/80 border-[#2a3348] text-slate-400'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                    }`}
                  />
                </div>

                {/* Status Tooltip */}
                <div className="hidden group-hover:flex absolute left-full ml-3 bottom-0 z-50 pointer-events-none items-center">
                  <div className="bg-[#1e2333] border border-[#2e374d] text-white text-xs px-3 py-1.5 rounded-xl shadow-2xl whitespace-nowrap">
                    <div className="font-semibold">{isRunning ? 'Execution Running' : 'System Idle'}</div>
                    <div className="text-[10px] text-slate-400">
                      {engine.toUpperCase()} • {runnerMode.toUpperCase()}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

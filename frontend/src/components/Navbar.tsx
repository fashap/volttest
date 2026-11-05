import React, { useState } from 'react';
import { Gauge, Terminal, GitCompare, Cpu, Menu, X, Activity, Calendar } from 'lucide-react';
import volttestIcon from '../assets/volttest-icon.png';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isRunning: boolean;
  engine: string;
  runnerMode: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  isRunning,
  engine,
  runnerMode,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const tabs = [
    { id: 'workspace', label: 'Workspace', fullLabel: 'Workspace & Scenario', icon: Gauge },
    { id: 'monitoring', label: 'Live Monitor', fullLabel: 'Live Monitoring', icon: Activity, alert: isRunning },
    { id: 'logs', label: 'Logs', fullLabel: 'Log & Debugger', icon: Terminal },
    { id: 'benchmark', label: 'Benchmark', fullLabel: 'A/B Benchmark', icon: GitCompare },
    { id: 'scheduler', label: 'Scheduler', fullLabel: 'Scheduler & CI/CD', icon: Calendar },
    { id: 'environment', label: 'Environment', fullLabel: 'Environment', icon: Cpu },
  ];


  const handleTabClick = (tabId: string) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-50 bg-[#161a25]/95 backdrop-blur-md border-b border-[#2a3348] print:hidden no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between">
        {/* Brand: Volttest Icon + Sharp Typography */}
        <div
          className="flex items-center space-x-3 cursor-pointer group py-0.5 select-none"
          onClick={() => handleTabClick('workspace')}
        >
          <div className="relative">
            <img
              src={volttestIcon}
              alt="Volttest Icon"
              className="w-9 h-9 sm:w-11 sm:h-11 object-contain rounded-xl shadow-md shadow-cyan-500/20 border border-cyan-400/40 transition-transform group-hover:scale-105"
            />
          </div>
          <div className="flex flex-col">
            <span className="text-lg sm:text-[22px] font-black tracking-tight text-white leading-none font-sans">
              Volttest
            </span>
            <span className="text-[9px] sm:text-[11px] font-bold tracking-[0.2em] text-cyan-400 mt-0.5 sm:mt-1 uppercase leading-none font-sans">
              Peak Resilience
            </span>
          </div>
        </div>

        {/* Desktop Navigation Tabs */}
        <nav className="hidden md:flex items-center space-x-1 bg-[#1a2030] p-1 rounded-xl border border-[#2a3348]">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabClick(tab.id)}
                className={`relative flex items-center space-x-2 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-brand-600 text-white shadow-md shadow-brand-600/30 font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-[#232b3f]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span>{tab.fullLabel}</span>
                {tab.alert && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping absolute -top-0.5 -right-0.5" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Status Pill & Mobile Menu Button */}
        <div className="flex items-center space-x-2 sm:space-x-3">
          <div className="hidden lg:flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-[#1a2030] border border-[#2a3348] text-xs">
            <span className="text-slate-400">Engine:</span>
            <span className="font-semibold text-slate-200 uppercase">{engine}</span>
            <span className="text-slate-600">•</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-300 uppercase font-mono">
              {runnerMode}
            </span>
          </div>

          <div
            className={`flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium border ${
              isRunning
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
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

          {/* Mobile Hamburger Toggle Button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 rounded-xl bg-[#1a2030] text-slate-300 border border-[#2a3348] hover:text-white hover:bg-[#232b3f] transition-all"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5 text-cyan-400" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Swipeable Tab Bar (Quick Access on mobile screens) */}
      <div className="md:hidden flex items-center space-x-1 px-3 py-1.5 overflow-x-auto no-scrollbar bg-[#121622]/90 border-t border-[#232c3f]">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => handleTabClick(tab.id)}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
                isActive
                  ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/30'
                  : 'text-slate-400 hover:text-slate-200 bg-[#181d2a]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.alert && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              )}
            </button>
          );
        })}
      </div>

      {/* Mobile Full Dropdown Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#161a25] border-b border-[#2a3348] px-4 py-3 space-y-2 animate-fadeIn shadow-2xl">
          <div className="text-[10px] uppercase font-bold tracking-wider text-slate-500 px-1 pt-1">
            Navigation Menu
          </div>
          <div className="grid grid-cols-1 gap-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => handleTabClick(tab.id)}
                  className={`flex items-center justify-between w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-brand-600/20 text-brand-300 border border-brand-500/40'
                      : 'text-slate-300 hover:bg-[#1f2637]'
                  }`}
                >
                  <div className="flex items-center space-x-2.5">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-brand-400' : 'text-slate-400'}`} />
                    <span>{tab.fullLabel}</span>
                  </div>
                  {tab.alert && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                      LIVE
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[#232c3f] flex items-center justify-between text-xs text-slate-400 px-1">
            <span>Engine: <strong className="text-slate-200 uppercase">{engine}</strong></span>
            <span>Runner: <strong className="text-slate-200 uppercase">{runnerMode}</strong></span>
          </div>
        </div>
      )}
    </header>
  );
};

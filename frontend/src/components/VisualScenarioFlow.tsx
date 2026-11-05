import React from 'react';
import {
  Layers,
  ArrowRight,
  ArrowDown,
  Link,
  ShieldCheck,
  Clock,
  Zap,
  Globe,
  Sliders,
  AlertTriangle,
  Code,
  CheckCircle2,
} from 'lucide-react';
import { TestScenario, TestStep } from '../types';

interface VisualScenarioFlowProps {
  scenario: TestScenario;
  onSelectStep?: (index: number) => void;
}

export const VisualScenarioFlow: React.FC<VisualScenarioFlowProps> = ({
  scenario,
  onSelectStep,
}) => {
  const { steps, traffic, sla, engine, runnerMode, flowType, failFast } = scenario;

  return (
    <div className="bg-[#181d2a] rounded-2xl border border-[#2a3348] p-5 sm:p-6 space-y-6 overflow-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#263045] pb-4">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-xl bg-brand-500/20 border border-brand-500/30 flex items-center justify-center text-brand-400">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">
              Visual Execution Flow &amp; Dependency Graph
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Diagram alur sekuensial multi-step, ekstraksi variabel, jeda waktu (think time), dan kriteria SLA
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2 self-start sm:self-auto">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-brand-500/15 text-brand-300 border border-brand-500/30 font-bold uppercase">
            {flowType === 'chained' ? 'Chained Multi-Step' : 'Single Endpoint'}
          </span>
          {failFast && (
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-bold">
              FAIL-FAST ACTIVE
            </span>
          )}
        </div>
      </div>

      {/* Visual Sequence Flow Canvas */}
      <div className="relative overflow-x-auto py-4">
        <div className="flex flex-col lg:flex-row items-center gap-4 lg:gap-3 min-w-max mx-auto justify-center">
          {/* Node 0: Client Traffic Generator Source */}
          <div className="w-64 p-4 rounded-2xl bg-[#141721] border border-[#263045] shadow-lg space-y-2.5 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Globe className="w-3 h-3 text-cyan-400" />
                Load Generator
              </span>
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                {engine.toUpperCase()} ({runnerMode})
              </span>
            </div>
            <div className="space-y-1">
              <div className="text-xs font-bold text-white">
                {traffic.type.toUpperCase()}: {traffic.targetVUs} VUs
              </div>
              <div className="text-[11px] text-slate-400">
                Durasi: {traffic.durationSec}s {traffic.rampUpSec ? `• Ramp-up: ${traffic.rampUpSec}s` : ''}
              </div>
            </div>
            <div className="text-[10px] text-slate-500 pt-1 border-t border-[#232a3a]">
              Virtual Users Spawn Pool
            </div>
          </div>

          {/* Connector Arrow */}
          <div className="flex flex-col items-center justify-center text-slate-500 shrink-0">
            <ArrowDown className="w-5 h-5 lg:hidden text-brand-400" />
            <ArrowRight className="w-5 h-5 hidden lg:block text-brand-400" />
            <span className="text-[9px] font-mono text-slate-500 uppercase">Spawn</span>
          </div>

          {/* Step Nodes */}
          {steps.map((step, idx) => {
            const isLastStep = idx === steps.length - 1;
            const hasExtractors = step.extractors && step.extractors.length > 0;
            const methodColor =
              step.method === 'GET'
                ? 'bg-blue-500/20 text-blue-400 border-blue-500/30'
                : step.method === 'POST'
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                : step.method === 'DELETE'
                ? 'bg-rose-500/20 text-rose-400 border-rose-500/30'
                : 'bg-amber-500/20 text-amber-400 border-amber-500/30';

            return (
              <React.Fragment key={step.id || idx}>
                {/* Step Card Node */}
                <div
                  onClick={() => onSelectStep && onSelectStep(idx)}
                  className="w-72 p-4 rounded-2xl bg-[#141721] hover:bg-[#191d2a] border border-[#2a354c] hover:border-brand-500/60 shadow-lg space-y-3 cursor-pointer transition-all shrink-0 group"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono font-bold text-slate-400">
                      STEP {idx + 1} OF {steps.length}
                    </span>
                    <span className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded border ${methodColor}`}>
                      {step.method}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-white group-hover:text-brand-300 transition-colors truncate">
                      {step.name}
                    </h4>
                    <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                      {step.url}
                    </p>
                  </div>

                  {/* Badges / Metrics */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#232a3a] text-[10px]">
                    <span className="inline-flex items-center text-slate-400 bg-[#1b202e] px-2 py-0.5 rounded border border-[#2b354b]">
                      <Clock className="w-2.5 h-2.5 mr-1 text-slate-400" />
                      Pacing: {step.pacingSec || 1}s
                    </span>

                    {step.body && (
                      <span className="inline-flex items-center text-cyan-300 bg-cyan-950/40 px-2 py-0.5 rounded border border-cyan-800/40 font-mono">
                        <Code className="w-2.5 h-2.5 mr-1" />
                        Payload
                      </span>
                    )}

                    {step.assertions && step.assertions.length > 0 && (
                      <span className="inline-flex items-center text-emerald-300 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-800/40 font-mono">
                        <CheckCircle2 className="w-2.5 h-2.5 mr-1" />
                        {step.assertions.length} Assertions
                      </span>
                    )}
                  </div>

                  {/* Variable Extractions if any */}
                  {hasExtractors && (
                    <div className="p-2 rounded-lg bg-brand-950/40 border border-brand-800/40 space-y-1 text-[10px]">
                      <span className="text-brand-300 font-semibold flex items-center gap-1">
                        <Link className="w-2.5 h-2.5" />
                        Ekstraksi Variabel Sesi:
                      </span>
                      <div className="flex flex-wrap gap-1 font-mono">
                        {step.extractors!.map((ext) => (
                          <span
                            key={ext.id}
                            className="bg-brand-900/60 text-brand-200 px-1.5 py-0.5 rounded border border-brand-700/50"
                          >
                            {`{{${ext.variableName}}}`}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Fail-Fast Branch Indicator */}
                  {failFast && (
                    <div className="text-[10px] text-rose-400/80 font-mono flex items-center gap-1">
                      <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                      <span>If status &gt;= 400: break flow</span>
                    </div>
                  )}
                </div>

                {/* Connector Arrow between steps */}
                {!isLastStep && (
                  <div className="flex flex-col items-center justify-center text-slate-500 shrink-0">
                    <ArrowDown className="w-5 h-5 lg:hidden text-slate-500" />
                    <ArrowRight className="w-5 h-5 hidden lg:block text-slate-500" />
                    {hasExtractors ? (
                      <span className="text-[9px] font-mono text-brand-400 uppercase font-bold">
                        Pindah Token
                      </span>
                    ) : (
                      <span className="text-[9px] font-mono text-slate-500 uppercase">Next</span>
                    )}
                  </div>
                )}
              </React.Fragment>
            );
          })}

          {/* Connector to SLA Node */}
          <div className="flex flex-col items-center justify-center text-slate-500 shrink-0">
            <ArrowDown className="w-5 h-5 lg:hidden text-emerald-400" />
            <ArrowRight className="w-5 h-5 hidden lg:block text-emerald-400" />
            <span className="text-[9px] font-mono text-emerald-400 uppercase font-bold">
              Evaluate
            </span>
          </div>

          {/* Final Node: SLA Thresholds & Circuit Breaker */}
          <div className="w-64 p-4 rounded-2xl bg-[#141721] border border-emerald-500/30 shadow-lg space-y-2.5 shrink-0">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                SLA &amp; Gatekeeper
              </span>
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                CRITERIA
              </span>
            </div>

            <div className="space-y-1 text-xs font-mono">
              <div className="flex justify-between text-slate-300">
                <span className="text-slate-400">Max Avg:</span>
                <span className="font-bold text-white">{sla.maxAvgLatencyMs}ms</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span className="text-slate-400">Max p95:</span>
                <span className="font-bold text-white">{sla.maxP95LatencyMs}ms</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span className="text-slate-400">Max Error:</span>
                <span className="font-bold text-white">{sla.maxErrorRatePct}%</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span className="text-slate-400">Circuit Breaker:</span>
                <span className="font-bold text-rose-400">{sla.circuitBreaker5xxPct}% 5xx</span>
              </div>
            </div>

            <div className="text-[10px] text-emerald-400/80 pt-1 border-t border-[#232a3a] flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              <span>Automatic Pass / Fail Gate</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};


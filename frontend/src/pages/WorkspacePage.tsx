import React, { useRef, useState } from 'react';
import {
  Play,
  Save,
  Plus,
  Trash2,
  ChevronUp,
  ChevronDown,
  Layers,
  Settings,
  ShieldAlert,
  Zap,
  Code,
  Sliders,
  Sparkles,
  Link,
  Copy,
  Check,
  Clock,
  Database,
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  Upload,
  Server,
  Target,
  ShieldCheck,
  Wifi,
  AlertCircle,
  Activity,
  RefreshCw,
} from 'lucide-react';
import { TestScenario, TestStep, VariableExtractor, HttpMethod, StepAssertion } from '../types';
import * as api from '../services/api';
import { TrafficCurvePreview } from '../components/TrafficCurvePreview';
import { NumericInput } from '../components/NumericInput';
import { ImportScenarioModal } from '../components/ImportScenarioModal';
import { VisualScenarioFlow } from '../components/VisualScenarioFlow';

interface WorkspacePageProps {
  scenarios: TestScenario[];
  activeScenario: TestScenario;
  setActiveScenario: (scenario: TestScenario) => void;
  onSaveScenario: (scenario: TestScenario) => Promise<TestScenario | void> | void;
  onCreateScenario?: (scenario: Omit<TestScenario, 'id' | 'createdAt' | 'updatedAt'>) => Promise<TestScenario | void>;
  onDeleteScenario?: (id: string) => Promise<void>;
  onLaunchTest: (scenario: TestScenario) => void;
  isLaunching: boolean;
  autoSaveStatus?: 'idle' | 'saving' | 'saved';
}

export const WorkspacePage: React.FC<WorkspacePageProps> = ({
  scenarios,
  activeScenario,
  setActiveScenario,
  onSaveScenario,
  onCreateScenario,
  onDeleteScenario,
  onLaunchTest,
  isLaunching,
  autoSaveStatus = 'idle',
}) => {
  const [copiedVar, setCopiedVar] = useState<string | null>(null);
  const [isSavedFeedback, setIsSavedFeedback] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [stepsViewMode, setStepsViewMode] = useState<'editor' | 'flowchart'>('editor');
  const [collapsedSteps, setCollapsedSteps] = useState<Record<string, boolean>>({});
  const stepCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const [testingExporter, setTestingExporter] = useState(false);
  const [exporterFeedback, setExporterFeedback] = useState<{ success: boolean; message: string } | null>(null);

  const handleTestExporter = async () => {
    const url = activeScenario.infraMonitoring?.prometheusUrl;
    if (!url) {
      setExporterFeedback({ success: false, message: 'Masukkan URL Prometheus exporter terlebih dahulu.' });
      return;
    }
    setTestingExporter(true);
    setExporterFeedback(null);
    try {
      const res = await api.testPrometheusExporter(url);
      if (res.success) {
        setExporterFeedback({
          success: true,
          message: `Terhubung sukses! ${res.exporterType} aktif (${res.metricsCount || 0} metrik terdeteksi).`,
        });
      } else {
        setExporterFeedback({ success: false, message: res.error || 'Gagal terhubung ke exporter.' });
      }
    } catch (e: any) {
      setExporterFeedback({ success: false, message: e.message || 'Error koneksi endpoint' });
    } finally {
      setTestingExporter(false);
    }
  };

  const handleAddAssertion = (stepIndex: number, assertion: StepAssertion) => {
    const steps = [...activeScenario.steps];
    const targetStep = steps[stepIndex];
    const assertions = [...(targetStep.assertions || []), assertion];
    steps[stepIndex] = { ...targetStep, assertions };
    setActiveScenario({ ...activeScenario, steps });
  };

  const handleRemoveAssertion = (stepIndex: number, assertionId: string) => {
    const steps = [...activeScenario.steps];
    const targetStep = steps[stepIndex];
    const assertions = (targetStep.assertions || []).filter((a) => a.id !== assertionId);
    steps[stepIndex] = { ...targetStep, assertions };
    setActiveScenario({ ...activeScenario, steps });
  };

  const handleImportScenario = (
    importedSteps: TestStep[],
    scenarioName?: string,
    mode: 'replace' | 'append' = 'replace',
  ) => {
    if (importedSteps.length === 0) return;

    if (mode === 'replace') {
      const updated: TestScenario = {
        ...activeScenario,
        name: scenarioName && scenarioName.trim() ? scenarioName : activeScenario.name,
        steps: importedSteps,
        flowType: importedSteps.length > 1 ? 'chained' : activeScenario.flowType,
      };
      setActiveScenario(updated);
    } else {
      const updated: TestScenario = {
        ...activeScenario,
        steps: [...activeScenario.steps, ...importedSteps],
        flowType: 'chained',
      };
      setActiveScenario(updated);
    }
  };

  // Collect all extracted variable names across steps
  const extractedVariables = activeScenario.steps
    .flatMap((s) => s.extractors || [])
    .map((e) => e.variableName)
    .filter(Boolean);

  const handleUpdateStep = (index: number, updated: Partial<TestStep>) => {
    const newSteps = [...activeScenario.steps];
    newSteps[index] = { ...newSteps[index], ...updated };
    setActiveScenario({ ...activeScenario, steps: newSteps });
  };

  const scrollToStep = (stepId: string) => {
    setCollapsedSteps((prev) => ({ ...prev, [stepId]: false }));
    setStepsViewMode('editor');
    setTimeout(() => {
      stepCardRefs.current[stepId]?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const toggleStepCollapse = (stepId: string) => {
    setCollapsedSteps((prev) => ({ ...prev, [stepId]: !prev[stepId] }));
  };

  const allStepsCollapsed =
    activeScenario.steps.length > 0 &&
    activeScenario.steps.every((s) => Boolean(collapsedSteps[s.id]));

  const toggleCollapseAllSteps = () => {
    if (allStepsCollapsed) {
      setCollapsedSteps({});
    } else {
      const next: Record<string, boolean> = {};
      activeScenario.steps.forEach((s) => {
        next[s.id] = true;
      });
      setCollapsedSteps(next);
    }
  };

  const handleAddStep = () => {
    const newId = `step-${Date.now()}`;
    const newStep: TestStep = {
      id: newId,
      name: `Step ${activeScenario.steps.length + 1}`,
      method: 'GET',
      url: 'https://httpbin.org/get',
      headers: { 'Accept': 'application/json' },
      pacingSec: 1,
      extractors: [],
    };
    setActiveScenario({
      ...activeScenario,
      steps: [...activeScenario.steps, newStep],
    });
    scrollToStep(newId);
  };

  const handleDuplicateStep = (index: number) => {
    const src = activeScenario.steps[index];
    const newId = `step-${Date.now()}`;
    const cloned: TestStep = {
      ...src,
      id: newId,
      name: `${src.name} (Copy)`,
      headers: { ...(src.headers || {}) },
      extractors: (src.extractors || []).map((ext, i) => ({
        ...ext,
        id: `ext-${Date.now()}-${i}`,
      })),
      assertions: (src.assertions || []).map((ast, i) => ({
        ...ast,
        id: `ast-${Date.now()}-${i}`,
      })),
    };
    const nextSteps = [...activeScenario.steps];
    nextSteps.splice(index + 1, 0, cloned);
    setActiveScenario({
      ...activeScenario,
      steps: nextSteps,
    });
    scrollToStep(newId);
  };

  const handleDeleteStep = (index: number) => {
    if (activeScenario.steps.length <= 1) return;
    const newSteps = activeScenario.steps.filter((_, i) => i !== index);
    setActiveScenario({ ...activeScenario, steps: newSteps });
  };

  const handleMoveStep = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= activeScenario.steps.length) return;
    const newSteps = [...activeScenario.steps];
    const temp = newSteps[index];
    newSteps[index] = newSteps[targetIdx];
    newSteps[targetIdx] = temp;
    setActiveScenario({ ...activeScenario, steps: newSteps });
  };

  const handleAddExtractor = (stepIndex: number) => {
    const step = activeScenario.steps[stepIndex];
    const newExtractor: VariableExtractor = {
      id: `ext-${Date.now()}`,
      source: 'body_json',
      expression: 'data.token',
      variableName: `var_${(step.extractors?.length || 0) + 1}`,
    };
    handleUpdateStep(stepIndex, {
      extractors: [...(step.extractors || []), newExtractor],
    });
  };

  const handleRemoveExtractor = (stepIndex: number, extIndex: number) => {
    const step = activeScenario.steps[stepIndex];
    const newExtractors = (step.extractors || []).filter((_, i) => i !== extIndex);
    handleUpdateStep(stepIndex, { extractors: newExtractors });
  };

  const handleCopyVar = (vName: string) => {
    navigator.clipboard.writeText(`{{${vName}}}`);
    setCopiedVar(vName);
    setTimeout(() => setCopiedVar(null), 1500);
  };

  const handleAppendTimestamp = () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

    // Check if name already has a timestamp suffix like " - 2026-10-29 09:55"
    const timestampRegex = /\s*-\s*\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/;
    let baseName = activeScenario.name;
    if (timestampRegex.test(baseName)) {
      baseName = baseName.replace(timestampRegex, '').trim();
    }
    const newName = `${baseName} - ${timestamp}`;
    setActiveScenario({ ...activeScenario, name: newName });
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSaveScenario(activeScenario);
      setIsSavedFeedback(true);
      setTimeout(() => setIsSavedFeedback(false), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateNew = async () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

    const newScenario: Omit<TestScenario, 'id' | 'createdAt' | 'updatedAt'> = {
      name: `Load Test ABC - ${timestamp}`,
      description: 'Custom benchmark load test scenario',
      engine: 'k6',
      runnerMode: 'native',
      flowType: 'single',
      traffic: {
        type: 'constant',
        targetVUs: 50,
        durationSec: 30,
        rampUpSec: 5,
      },
      sla: {
        maxAvgLatencyMs: 500,
        maxP90LatencyMs: 800,
        maxP95LatencyMs: 1000,
        maxErrorRatePct: 1,
        circuitBreaker5xxPct: 50,
      },
      failFast: false,
      steps: [
        {
          id: `step-${Date.now()}`,
          name: 'Primary API Endpoint',
          method: 'GET',
          url: 'https://httpbin.org/get',
          headers: { 'Accept': 'application/json' },
          pacingSec: 1,
          extractors: [],
        },
      ],
    };

    if (onCreateScenario) {
      await onCreateScenario(newScenario);
    }
  };

  const handleDuplicate = async () => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

    const timestampRegex = /\s*-\s*\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/;
    const baseName = activeScenario.name.replace(timestampRegex, '').trim();

    const cloneScenario: Omit<TestScenario, 'id' | 'createdAt' | 'updatedAt'> = {
      name: `${baseName} - ${timestamp}`,
      description: activeScenario.description || 'Cloned scenario',
      engine: activeScenario.engine,
      runnerMode: activeScenario.runnerMode,
      flowType: activeScenario.flowType,
      traffic: { ...activeScenario.traffic },
      sla: { ...activeScenario.sla },
      failFast: activeScenario.failFast,
      steps: JSON.parse(JSON.stringify(activeScenario.steps)),
    };

    if (onCreateScenario) {
      await onCreateScenario(cloneScenario);
    }
  };

  const handleDelete = async () => {
    if (scenarios.length <= 1) return;
    if (window.confirm(`Are you sure you want to delete scenario "${activeScenario.name}"?`)) {
      if (onDeleteScenario) {
        await onDeleteScenario(activeScenario.id);
      }
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-6 sm:space-y-8">
      {/* Top Banner & Scenario Management */}
      <div className="bg-[#1a2030] p-4 sm:p-6 rounded-2xl border border-[#2a3348] shadow-sm space-y-4">
        {/* Row 1: Scenario Workspace Header */}
        <div className="flex items-center space-x-3 pb-3 border-b border-[#263045]">
          <div className="w-9 h-9 rounded-xl bg-brand-500/15 border border-brand-500/30 flex items-center justify-center text-brand-400 shrink-0 shadow-sm">
            <Layers className="w-4 h-4 text-cyan-400" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
                Scenario Workspace
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-500/15 text-brand-300 border border-brand-500/30">
                Active Preset
              </span>
              {autoSaveStatus === 'saving' && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 animate-pulse">
                  Auto-saving...
                </span>
              )}
              {autoSaveStatus === 'saved' && (
                <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  <Check className="w-2.5 h-2.5" />
                  <span>Auto-saved</span>
                </span>
              )}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 font-medium mt-0.5">
              Configure test flows, engine parameters, traffic curves and SLA thresholds
            </p>
          </div>
        </div>

        {/* Row 2: Action Buttons Toolbar (Dropdown beside New, Delete beside Save, Launch on the right) */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Scenario Selector Dropdown + New + Duplicate + Save + Delete */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Scenario Selector Dropdown (moved here beside New button) */}
            <div className="flex items-center space-x-2 bg-[#141721] px-3 py-1.5 rounded-xl border border-[#2a3348]">
              <label htmlFor="scenario-select" className="text-xs text-slate-400 font-medium whitespace-nowrap">
                Scenario:
              </label>
              <select
                id="scenario-select"
                value={activeScenario.id}
                onChange={(e) => {
                  const selected = scenarios.find((s) => s.id === e.target.value);
                  if (selected) setActiveScenario(selected);
                }}
                aria-label="Select Test Scenario"
                className="bg-transparent text-slate-200 text-xs font-semibold focus:outline-none max-w-[180px] sm:max-w-[230px] truncate cursor-pointer"
              >
                {scenarios.map((s) => (
                  <option key={s.id} value={s.id} className="bg-[#1a2030] text-slate-200">
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {/* New Scenario Button */}
            <button
              type="button"
              onClick={handleCreateNew}
              title="Create brand new scenario"
              className="flex items-center space-x-1 px-3 py-2 rounded-xl bg-[#232b3f] hover:bg-[#2b354e] border border-[#34405d] text-xs font-semibold text-slate-200 transition-all shadow-sm active:scale-95"
            >
              <Plus className="w-3.5 h-3.5 text-cyan-400" />
              <span>New</span>
            </button>

            {/* Duplicate / Clone Button */}
            <button
              type="button"
              onClick={handleDuplicate}
              title="Duplicate current scenario as a new one with timestamp"
              className="flex items-center space-x-1 px-3 py-2 rounded-xl bg-[#232b3f] hover:bg-[#2b354e] border border-[#34405d] text-xs font-semibold text-slate-200 transition-all shadow-sm active:scale-95"
            >
              <Copy className="w-3.5 h-3.5 text-indigo-400" />
              <span>Duplicate</span>
            </button>

            {/* Import Scenario / Postman / cURL */}
            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              title="Import endpoint dari Postman Collection (v2.1) atau perintah cURL"
              className="flex items-center space-x-1 px-3 py-2 rounded-xl bg-[#232b3f] hover:bg-[#2b354e] border border-[#34405d] text-xs font-semibold text-slate-200 transition-all shadow-sm active:scale-95"
            >
              <Upload className="w-3.5 h-3.5 text-amber-400" />
              <span>Import</span>
            </button>

            {/* Save Button */}
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              title="Save changes to this scenario"
              className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all shadow-sm border active:scale-95 ${isSavedFeedback
                ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                : 'bg-[#232b3f] hover:bg-[#2b354e] border-[#34405d] text-slate-200'
                }`}
            >
              {isSavedFeedback ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Saved!</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5 text-slate-300" />
                  <span>{isSaving ? 'Saving...' : 'Save'}</span>
                </>
              )}
            </button>

            {/* Delete button (moved right beside Save button) */}
            {scenarios.length > 1 && (
              <button
                type="button"
                onClick={handleDelete}
                title="Delete this scenario"
                className="p-2.5 rounded-xl bg-[#232b3f] hover:bg-rose-500/20 border border-[#34405d] hover:border-rose-500/40 text-slate-400 hover:text-rose-400 transition-all shadow-sm active:scale-95"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Right: Launch Load Test Button */}
          <div className="w-full sm:w-auto flex justify-end">
            <button
              type="button"
              onClick={() => onLaunchTest(activeScenario)}
              disabled={isLaunching}
              className="w-full sm:w-auto flex items-center justify-center space-x-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 text-xs font-bold text-white shadow-lg shadow-brand-600/25 transition-all transform active:scale-95 disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isLaunching ? 'Starting Test...' : 'Launch Load Test'}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Editable Scenario Name and Description */}
        <div className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex-1 relative flex items-center">
              <input
                type="text"
                value={activeScenario.name}
                onChange={(e) => setActiveScenario({ ...activeScenario, name: e.target.value })}
                placeholder="Enter scenario name (e.g. Load Test ABC)"
                className="text-lg sm:text-2xl font-bold text-white bg-[#141721]/80 hover:bg-[#141721] focus:bg-[#141721] border border-[#2a3348] focus:border-brand-500 rounded-xl px-3.5 py-2 w-full focus:outline-none transition-all shadow-inner tracking-tight"
              />
            </div>
            <button
              type="button"
              onClick={handleAppendTimestamp}
              title="Add or update timestamp at the end of scenario name"
              className="shrink-0 flex items-center justify-center space-x-1.5 px-3 py-2.5 rounded-xl bg-cyan-950/40 hover:bg-cyan-900/60 border border-cyan-800/50 text-xs font-semibold text-cyan-300 transition-all shadow-sm"
            >
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
              <span>+ Timestamp</span>
            </button>
          </div>

          <div>
            <input
              type="text"
              value={activeScenario.description || ''}
              onChange={(e) => setActiveScenario({ ...activeScenario, description: e.target.value })}
              placeholder="Add scenario description or benchmark notes..."
              className="text-xs text-slate-300 bg-[#141721]/40 hover:bg-[#141721]/80 focus:bg-[#141721] border border-transparent hover:border-[#263045] focus:border-brand-500 rounded-lg px-2.5 py-1.5 w-full focus:outline-none transition-colors"
            />
          </div>
        </div>
      </div>

      {/* Grid: Engines & Traffic Shaping */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Card 1: Engine & Execution Mode */}
        <div className="bg-[#1a2030] p-6 rounded-2xl border border-[#2a3348] space-y-5">
          <div className="flex items-center space-x-2 text-sm font-semibold text-slate-200">
            <Zap className="w-4 h-4 text-brand-400" />
            <span>Engine & Runner Strategy</span>
          </div>

          {/* Engine Selector */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-400">Load Testing Engine:</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setActiveScenario({ ...activeScenario, engine: 'k6' })}
                className={`flex flex-col items-start p-3 rounded-xl border text-left transition-all ${activeScenario.engine === 'k6'
                  ? 'bg-brand-600/15 border-brand-500/60 text-white'
                  : 'bg-[#141721] border-[#263045] text-slate-400 hover:border-slate-600'
                  }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-bold text-sm text-slate-200">k6 (Go)</span>
                  {activeScenario.engine === 'k6' && <Check className="w-3.5 h-3.5 text-brand-400" />}
                </div>
                <span className="text-[11px] text-slate-400 mt-1">Lightweight, ultra-high concurrency</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveScenario({ ...activeScenario, engine: 'locust' })}
                className={`flex flex-col items-start p-3 rounded-xl border text-left transition-all ${activeScenario.engine === 'locust'
                  ? 'bg-brand-600/15 border-brand-500/60 text-white'
                  : 'bg-[#141721] border-[#263045] text-slate-400 hover:border-slate-600'
                  }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-bold text-sm text-slate-200">Locust (Python)</span>
                  {activeScenario.engine === 'locust' && <Check className="w-3.5 h-3.5 text-brand-400" />}
                </div>
                <span className="text-[11px] text-slate-400 mt-1">Complex Python user flow scripting</span>
              </button>
            </div>
          </div>

          {/* Runner Mode (Native vs Docker) */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-400">Execution Environment:</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setActiveScenario({ ...activeScenario, runnerMode: 'native' })}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${activeScenario.runnerMode === 'native'
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#141721] border-[#263045] text-slate-400 hover:text-slate-200'
                  }`}
              >
                Native Host (Fast)
              </button>
              <button
                type="button"
                onClick={() => setActiveScenario({ ...activeScenario, runnerMode: 'docker' })}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${activeScenario.runnerMode === 'docker'
                  ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-300'
                  : 'bg-[#141721] border-[#263045] text-slate-400 hover:text-slate-200'
                  }`}
              >
                Docker Container
              </button>
            </div>
          </div>

          {/* Flow Type & Fail Fast */}
          <div className="pt-2 border-t border-[#263045] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">Flow Mode:</span>
              <div className="flex items-center space-x-1 bg-[#141721] p-1 rounded-lg border border-[#263045]">
                <button
                  type="button"
                  onClick={() => setActiveScenario({ ...activeScenario, flowType: 'single' })}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold ${activeScenario.flowType === 'single'
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                    }`}
                >
                  Single Endpoint
                </button>
                <button
                  type="button"
                  onClick={() => setActiveScenario({ ...activeScenario, flowType: 'chained' })}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold ${activeScenario.flowType === 'chained'
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                    }`}
                >
                  Chained Flow
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-slate-300">Fail-Fast Policy</div>
                <div className="text-[11px] text-slate-500">Abort remaining steps if step 1 fails</div>
              </div>
              <input
                type="checkbox"
                checked={activeScenario.failFast}
                onChange={(e) => setActiveScenario({ ...activeScenario, failFast: e.target.checked })}
                aria-label="Fail-Fast Policy"
                className="w-4 h-4 rounded border-slate-700 text-brand-600 focus:ring-0 focus:ring-offset-0 bg-[#141721] cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Card 2: Traffic Shaping */}
        <div className="bg-[#1a2030] p-6 rounded-2xl border border-[#2a3348] space-y-4">
          <div className="flex items-center space-x-2 text-sm font-semibold text-slate-200">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <span>Traffic Shaping & Load Curve</span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {(['constant', 'ramp_up', 'spike', 'breakpoint'] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() =>
                  setActiveScenario({
                    ...activeScenario,
                    traffic: {
                      ...activeScenario.traffic,
                      type,
                      breakpoint: activeScenario.traffic.breakpoint || {
                        startVUs: 10,
                        stepVUs: 25,
                        stepIntervalSec: 15,
                        maxVUs: 500,
                        degradationErrorRatePct: 2,
                        degradationP95Ms: 800,
                      },
                    },
                  })
                }
                className={`h-9 px-2 flex items-center justify-center space-x-1.5 rounded-xl text-xs font-semibold capitalize border transition-all truncate ${activeScenario.traffic.type === type
                  ? 'bg-brand-600 text-white border-brand-500 shadow-md ring-1 ring-brand-400/30'
                  : 'bg-[#141721] text-slate-400 border-[#263045] hover:text-slate-200 hover:border-slate-600'
                  }`}
              >
                {type === 'breakpoint' && <Target className="w-3.5 h-3.5 text-cyan-400 shrink-0" />}
                <span className="truncate">{type === 'breakpoint' ? 'Breakpoint' : type.replace('_', ' ')}</span>
              </button>
            ))}
          </div>

          {activeScenario.traffic.type === 'breakpoint' ? (
            <div className="space-y-3 p-3.5 bg-[#141721] rounded-xl border border-brand-500/30">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-brand-300 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Breakpoint Auto-Step Parameters</span>
                </span>
                <span className="text-[10px] text-slate-400 font-mono">Batas otomatis sizing</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <div className="h-5 flex items-center">
                    <label className="text-[10px] font-medium text-slate-400 whitespace-nowrap">Start VUs:</label>
                  </div>
                  <NumericInput
                    min={1}
                    max={500}
                    value={activeScenario.traffic.breakpoint?.startVUs ?? 10}
                    onChange={(val) =>
                      setActiveScenario({
                        ...activeScenario,
                        traffic: {
                          ...activeScenario.traffic,
                          breakpoint: {
                            ...(activeScenario.traffic.breakpoint || { startVUs: 10, stepVUs: 25, stepIntervalSec: 15, maxVUs: 500 }),
                            startVUs: val,
                          },
                        },
                      })
                    }
                    className="w-full bg-[#1a2030] text-slate-200 border border-[#2a354c] text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <div className="h-5 flex items-center">
                    <label className="text-[10px] font-medium text-slate-400 whitespace-nowrap">Step (+VUs):</label>
                  </div>
                  <NumericInput
                    min={1}
                    max={200}
                    value={activeScenario.traffic.breakpoint?.stepVUs ?? 25}
                    onChange={(val) =>
                      setActiveScenario({
                        ...activeScenario,
                        traffic: {
                          ...activeScenario.traffic,
                          breakpoint: {
                            ...(activeScenario.traffic.breakpoint || { startVUs: 10, stepVUs: 25, stepIntervalSec: 15, maxVUs: 500 }),
                            stepVUs: val,
                          },
                        },
                      })
                    }
                    className="w-full bg-[#1a2030] text-slate-200 border border-[#2a354c] text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <div className="h-5 flex items-center">
                    <label className="text-[10px] font-medium text-slate-400 whitespace-nowrap">Interval (s):</label>
                  </div>
                  <NumericInput
                    min={5}
                    max={120}
                    value={activeScenario.traffic.breakpoint?.stepIntervalSec ?? 15}
                    onChange={(val) =>
                      setActiveScenario({
                        ...activeScenario,
                        traffic: {
                          ...activeScenario.traffic,
                          breakpoint: {
                            ...(activeScenario.traffic.breakpoint || { startVUs: 10, stepVUs: 25, stepIntervalSec: 15, maxVUs: 500 }),
                            stepIntervalSec: val,
                          },
                        },
                      })
                    }
                    className="w-full bg-[#1a2030] text-slate-200 border border-[#2a354c] text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-brand-500"
                  />
                </div>
                <div>
                  <div className="h-5 flex items-center">
                    <label className="text-[10px] font-medium text-slate-400 whitespace-nowrap">Max VUs:</label>
                  </div>
                  <NumericInput
                    min={50}
                    max={5000}
                    value={activeScenario.traffic.breakpoint?.maxVUs ?? 500}
                    onChange={(val) =>
                      setActiveScenario({
                        ...activeScenario,
                        traffic: {
                          ...activeScenario.traffic,
                          breakpoint: {
                            ...(activeScenario.traffic.breakpoint || { startVUs: 10, stepVUs: 25, stepIntervalSec: 15, maxVUs: 500 }),
                            maxVUs: val,
                          },
                        },
                      })
                    }
                    className="w-full bg-[#1a2030] text-slate-200 border border-[#2a354c] text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#222a3a] space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-300 flex items-center gap-1.5 text-[11px]">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
                    <span>Degradation Trip Limits (Breakpoint Marker)</span>
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">Batas toleransi</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="h-5 flex items-center justify-between">
                      <label className="text-[10px] font-medium text-slate-400">Error Rate Limit:</label>
                      <span className="text-[9px] text-rose-400 font-mono font-semibold">Max %</span>
                    </div>
                    <NumericInput
                      min={0.1}
                      max={50}
                      step={0.5}
                      value={activeScenario.traffic.breakpoint?.degradationErrorRatePct ?? 2}
                      onChange={(val) =>
                        setActiveScenario({
                          ...activeScenario,
                          traffic: {
                            ...activeScenario.traffic,
                            breakpoint: {
                              ...(activeScenario.traffic.breakpoint || { startVUs: 10, stepVUs: 25, stepIntervalSec: 15, maxVUs: 500 }),
                              degradationErrorRatePct: val,
                            },
                          },
                        })
                      }
                      className="w-full bg-[#1a2030] text-rose-300 border border-rose-500/30 text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-rose-500"
                    />
                  </div>
                  <div>
                    <div className="h-5 flex items-center justify-between">
                      <label className="text-[10px] font-medium text-slate-400">p95 Latency Limit:</label>
                      <span className="text-[9px] text-amber-400 font-mono font-semibold">Max ms</span>
                    </div>
                    <NumericInput
                      min={50}
                      max={10000}
                      value={activeScenario.traffic.breakpoint?.degradationP95Ms ?? 800}
                      onChange={(val) =>
                        setActiveScenario({
                          ...activeScenario,
                          traffic: {
                            ...activeScenario.traffic,
                            breakpoint: {
                              ...(activeScenario.traffic.breakpoint || { startVUs: 10, stepVUs: 25, stepIntervalSec: 15, maxVUs: 500 }),
                              degradationP95Ms: val,
                            },
                          },
                        })
                      }
                      className="w-full bg-[#1a2030] text-amber-300 border border-amber-500/30 text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                <label className="flex items-center space-x-2 pt-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(activeScenario.traffic.breakpoint?.autoStopOnDegradation)}
                    onChange={(e) =>
                      setActiveScenario({
                        ...activeScenario,
                        traffic: {
                          ...activeScenario.traffic,
                          breakpoint: {
                            ...(activeScenario.traffic.breakpoint || { startVUs: 10, stepVUs: 25, stepIntervalSec: 15, maxVUs: 500 }),
                            autoStopOnDegradation: e.target.checked,
                          },
                        },
                      })
                    }
                    className="w-3.5 h-3.5 rounded bg-[#141721] border-[#32405d] text-amber-500 focus:ring-0"
                  />
                  <span>Auto-stop test saat melebihi SLA (kosongkan agar lanjut sampai selesai / Abort manual)</span>
                </label>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-medium text-slate-400">Target VUs:</label>
                <NumericInput
                  min={1}
                  max={5000}
                  value={activeScenario.traffic.targetVUs}
                  onChange={(val) =>
                    setActiveScenario({
                      ...activeScenario,
                      traffic: { ...activeScenario.traffic, targetVUs: val },
                    })
                  }
                  className="w-full mt-1 bg-[#141721] text-slate-200 border border-[#263045] text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-brand-500"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-400">Duration (s):</label>
                <NumericInput
                  min={1}
                  max={3600}
                  value={activeScenario.traffic.durationSec}
                  onChange={(val) =>
                    setActiveScenario({
                      ...activeScenario,
                      traffic: { ...activeScenario.traffic, durationSec: val },
                    })
                  }
                  className="w-full mt-1 bg-[#141721] text-slate-200 border border-[#263045] text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-brand-500"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-slate-400">Ramp Up (s):</label>
                <NumericInput
                  min={0}
                  max={600}
                  value={activeScenario.traffic.rampUpSec ?? 0}
                  onChange={(val) =>
                    setActiveScenario({
                      ...activeScenario,
                      traffic: { ...activeScenario.traffic, rampUpSec: val },
                    })
                  }
                  className="w-full mt-1 bg-[#141721] text-slate-200 border border-[#263045] text-xs font-mono rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-brand-500"
                />
              </div>
            </div>
          )}

          {/* Dynamic Curve Visualizer */}
          <TrafficCurvePreview config={activeScenario.traffic} />
        </div>

        {/* Card 3: SLA Targets & Circuit Breaker */}
        <div className="bg-[#1a2030] p-6 rounded-2xl border border-[#2a3348] space-y-4">
          <div className="flex items-center space-x-2 text-sm font-semibold text-slate-200">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <span>SLA Thresholds & Circuit Breaker</span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-slate-400">Max Avg Latency:</label>
              <div className="flex items-center mt-1">
                <NumericInput
                  min={1}
                  value={activeScenario.sla.maxAvgLatencyMs}
                  onChange={(val) =>
                    setActiveScenario({
                      ...activeScenario,
                      sla: { ...activeScenario.sla, maxAvgLatencyMs: val },
                    })
                  }
                  className="w-full bg-[#141721] text-slate-200 border border-[#263045] font-mono rounded-l-lg px-2.5 py-1.5 focus:outline-none focus:border-brand-500 text-xs"
                />
                <span className="bg-[#232b3f] text-slate-400 px-2.5 py-1.5 border border-l-0 border-[#263045] rounded-r-lg text-xs font-mono font-medium">
                  ms
                </span>
              </div>
            </div>

            <div>
              <label className="text-slate-400">Max p95 Latency:</label>
              <div className="flex items-center mt-1">
                <NumericInput
                  min={1}
                  value={activeScenario.sla.maxP95LatencyMs}
                  onChange={(val) =>
                    setActiveScenario({
                      ...activeScenario,
                      sla: { ...activeScenario.sla, maxP95LatencyMs: val },
                    })
                  }
                  className="w-full bg-[#141721] text-slate-200 border border-[#263045] font-mono rounded-l-lg px-2.5 py-1.5 focus:outline-none focus:border-brand-500 text-xs"
                />
                <span className="bg-[#232b3f] text-slate-400 px-2.5 py-1.5 border border-l-0 border-[#263045] rounded-r-lg text-xs font-mono font-medium">
                  ms
                </span>
              </div>
            </div>

            <div>
              <label className="text-slate-400">Max Error Rate:</label>
              <div className="flex items-center mt-1">
                <NumericInput
                  min={0}
                  max={100}
                  allowFloat={true}
                  value={activeScenario.sla.maxErrorRatePct}
                  onChange={(val) =>
                    setActiveScenario({
                      ...activeScenario,
                      sla: { ...activeScenario.sla, maxErrorRatePct: val },
                    })
                  }
                  className="w-full bg-[#141721] text-slate-200 border border-[#263045] font-mono rounded-l-lg px-2.5 py-1.5 focus:outline-none focus:border-brand-500 text-xs"
                />
                <span className="bg-[#232b3f] text-slate-400 px-2.5 py-1.5 border border-l-0 border-[#263045] rounded-r-lg text-xs font-mono font-medium">
                  %
                </span>
              </div>
            </div>

            <div>
              <label className="text-rose-400 font-medium">Circuit Breaker (5xx):</label>
              <div className="flex items-center mt-1">
                <NumericInput
                  min={0}
                  max={100}
                  value={activeScenario.sla.circuitBreaker5xxPct}
                  onChange={(val) =>
                    setActiveScenario({
                      ...activeScenario,
                      sla: { ...activeScenario.sla, circuitBreaker5xxPct: val },
                    })
                  }
                  className="w-full bg-[#141721] text-rose-300 border border-rose-500/40 font-mono rounded-l-lg px-2.5 py-1.5 focus:outline-none focus:border-rose-500 text-xs"
                />
                <span className="bg-rose-950/30 text-rose-400 px-2.5 py-1.5 border border-l-0 border-rose-500/40 rounded-r-lg text-xs font-mono font-semibold">
                  %
                </span>
              </div>
            </div>
          </div>

          <div className="bg-[#141721] p-3 rounded-xl border border-[#263045] text-[11px] text-slate-400">
            <span className="text-amber-400 font-semibold">Automatic Emergency Teardown:</span>{' '}
            {activeScenario.sla.circuitBreaker5xxPct > 0
              ? `If 5xx errors exceed ${activeScenario.sla.circuitBreaker5xxPct}%, the runner trips the circuit breaker (set 0% to disable auto-abort).`
              : 'Disabled (0%): test continues even on 5xx spikes until completion or manual Emergency Abort.'}
          </div>
        </div>
      </div>

      {/* Available Variables & Faker Generation Banner */}
      <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center space-x-2 text-xs">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <span className="text-white font-bold">Dynamic Interpolation &amp; Faker Variables:</span>
            <span className="text-slate-400 hidden sm:inline">Klik token untuk menyalin ke URL / Header / Body JSON</span>
          </div>
          <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
            AUTO-RESOLVED PER REQUEST
          </span>
        </div>

        {/* Faker Token Chips */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="text-[11px] text-slate-400 font-medium mr-1">Faker Tokens:</span>
          {[
            { token: '{{$randomUUID}}', label: 'Random UUID' },
            { token: '{{$randomEmail}}', label: 'Random Email' },
            { token: '{{$randomFullName}}', label: 'Random Name' },
            { token: '{{$randomInt}}', label: 'Random 5-digit Int' },
            { token: '{{$timestamp}}', label: 'Timestamp (ms)' },
          ].map((item) => (
            <button
              key={item.token}
              type="button"
              onClick={() => handleCopyVar(item.token.replace(/^\{\{|\}\}$/g, ''))}
              title={`Copy ${item.token}`}
              className="flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[#141721] hover:bg-[#1f2638] text-cyan-300 border border-[#2a3348] text-xs font-mono transition-all active:scale-95"
            >
              <span>{item.token}</span>
              {copiedVar === item.token.replace(/^\{\{|\}\}$/g, '') ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-slate-500" />
              )}
            </button>
          ))}
        </div>

        {/* Chained Extracted Variables */}
        {extractedVariables.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-2 border-t border-[#232b3d]">
            <span className="text-[11px] text-slate-400 font-medium mr-1">Chained Session Vars:</span>
            {extractedVariables.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => handleCopyVar(v)}
                className="flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-brand-500/15 hover:bg-brand-500/25 text-brand-300 border border-brand-500/30 text-xs font-mono transition-all active:scale-95"
              >
                <span>{`{{${v}}}`}</span>
                {copiedVar === v ? (
                  <Check className="w-3 h-3 text-emerald-400" />
                ) : (
                  <Copy className="w-3 h-3 text-slate-400" />
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Dynamic Data Feeder & CSV Parameterization Section */}
      <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#263045]">
          <div className="flex items-center space-x-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm sm:text-base font-bold text-white">
                  Dynamic Data Feeder &amp; CSV Parameterization
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-400/30">
                  DATA-DRIVEN LOAD
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Umpankan dataset pengguna/transaksi dari CSV agar setiap Virtual User menggunakan kredensial atau parameter yang unik.
              </p>
            </div>
          </div>

          {/* Toggle Feeder ON/OFF */}
          <button
            type="button"
            onClick={() => {
              const currentFeeder = activeScenario.dataFeeder || {
                enabled: false,
                strategy: 'sequential',
                csvContent: '',
              };
              setActiveScenario({
                ...activeScenario,
                dataFeeder: {
                  ...currentFeeder,
                  enabled: !currentFeeder.enabled,
                },
              });
            }}
            className={`flex items-center space-x-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all border ${activeScenario.dataFeeder?.enabled
              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 shadow-sm'
              : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-slate-200'
              }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${activeScenario.dataFeeder?.enabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                }`}
            />
            <span>{activeScenario.dataFeeder?.enabled ? 'FEEDER AKTIF' : 'FEEDER NONAKTIF'}</span>
          </button>
        </div>

        {activeScenario.dataFeeder?.enabled && (
          <div className="space-y-4 pt-1 animate-fadeIn">
            {/* Feeder Strategy Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  id: 'sequential',
                  title: 'Sequential Iteration',
                  desc: 'Baris dibaca berurutan berulang dari awal hingga akhir dataset.',
                },
                {
                  id: 'random',
                  title: 'Random Sampling',
                  desc: 'Setiap request memilih baris acak untuk simulasi trafik dinamis.',
                },
                {
                  id: 'unique_per_vu',
                  title: 'Unique Row per VU',
                  desc: 'Setiap VU mendapatkan akun/baris unik khusus (VU-1 -> Baris 1).',
                },
              ].map((strat) => {
                const isSelected = (activeScenario.dataFeeder?.strategy || 'sequential') === strat.id;
                return (
                  <button
                    key={strat.id}
                    type="button"
                    onClick={() =>
                      setActiveScenario({
                        ...activeScenario,
                        dataFeeder: {
                          ...(activeScenario.dataFeeder || { enabled: true, csvContent: '' }),
                          strategy: strat.id as any,
                        },
                      })
                    }
                    className={`p-3.5 rounded-xl border text-left transition-all ${isSelected
                      ? 'bg-brand-600/20 border-brand-500 text-white shadow-md'
                      : 'bg-[#141721] border-[#263045] text-slate-400 hover:border-slate-600'
                      }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-xs text-slate-200">{strat.title}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-brand-400" />}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1 leading-snug">{strat.desc}</p>
                  </button>
                );
              })}
            </div>

            {/* CSV Input & Preview */}
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="text-xs font-semibold text-slate-300 flex items-center space-x-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-cyan-400" />
                  <span>Isi CSV Data (Header di baris pertama):</span>
                </label>

                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => {
                      const sampleCsv = `username,password,role,userId\nuser_alpha,Pass123!,admin,1001\nuser_beta,Pass123!,customer,1002\nuser_gamma,Pass123!,customer,1003\nuser_delta,Pass123!,auditor,1004`;
                      setActiveScenario({
                        ...activeScenario,
                        dataFeeder: {
                          ...(activeScenario.dataFeeder || { enabled: true, strategy: 'sequential' }),
                          csvContent: sampleCsv,
                          fileName: 'sample_users.csv',
                          columns: ['username', 'password', 'role', 'userId'],
                        },
                      });
                    }}
                    className="text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 px-2 py-1 rounded bg-cyan-950/40 border border-cyan-800/40 transition-colors"
                  >
                    + Load Contoh Users CSV
                  </button>

                  <label className="cursor-pointer text-[11px] font-semibold text-slate-300 hover:text-white px-2.5 py-1 rounded bg-[#232b3f] hover:bg-[#2b354e] border border-[#34405d] transition-colors flex items-center space-x-1">
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Upload CSV</span>
                    <input
                      type="file"
                      accept=".csv,text/csv"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (event) => {
                            const text = event.target?.result as string;
                            if (text) {
                              const lines = text.trim().split(/\r?\n/).filter(Boolean);
                              const headers = lines[0] ? lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, '')) : [];
                              setActiveScenario({
                                ...activeScenario,
                                dataFeeder: {
                                  enabled: true,
                                  strategy: activeScenario.dataFeeder?.strategy || 'sequential',
                                  csvContent: text,
                                  fileName: file.name,
                                  columns: headers,
                                },
                              });
                            }
                          };
                          reader.readAsText(file);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <textarea
                rows={4}
                value={activeScenario.dataFeeder?.csvContent || ''}
                onChange={(e) => {
                  const text = e.target.value;
                  const lines = text.trim().split(/\r?\n/).filter(Boolean);
                  const headers = lines[0] ? lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, '')) : [];
                  setActiveScenario({
                    ...activeScenario,
                    dataFeeder: {
                      enabled: true,
                      strategy: activeScenario.dataFeeder?.strategy || 'sequential',
                      csvContent: text,
                      fileName: activeScenario.dataFeeder?.fileName || 'dataset.csv',
                      columns: headers,
                    },
                  });
                }}
                placeholder="username,password,role,userId&#10;user_alpha,Secret123!,admin,1001&#10;user_beta,Secret123!,customer,1002"
                className="w-full bg-[#141721] text-cyan-200 border border-[#263045] focus:border-cyan-500 rounded-xl p-3 text-xs font-mono focus:outline-none transition-all"
              />

              {/* Detected Column Badges */}
              {activeScenario.dataFeeder?.columns && activeScenario.dataFeeder.columns.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-slate-400 font-medium">Kolom Terdeteksi (Klik untuk salin):</span>
                  {activeScenario.dataFeeder.columns.map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => handleCopyVar(col)}
                      className="flex items-center space-x-1 px-2 py-0.5 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[11px] font-mono transition-all"
                    >
                      <span>{`{{${col}}}`}</span>
                      {copiedVar === col ? (
                        <Check className="w-3 h-3 text-emerald-400" />
                      ) : (
                        <Copy className="w-3 h-3 text-emerald-500/60" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Target Server Telemetry (Prometheus / Agent Connector) Card */}
      <div className="bg-[#1a1f2e] border border-[#263045] rounded-2xl p-5 shadow-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shadow-sm">
              <Server className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-bold text-white tracking-tight">
                  Target Server Telemetry (Prometheus / Agent Connector)
                </h3>
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                  Real Remote Infra
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Tarik metrik hardware nyata langsung dari server target (CPU, RAM, Open Sockets, Disk I/O) selama pengujian berlangsung.
              </p>
            </div>
          </div>

          <label className="relative inline-flex items-center cursor-pointer select-none">
            <input
              type="checkbox"
              checked={activeScenario.infraMonitoring?.enabled || false}
              onChange={(e) => {
                setActiveScenario({
                  ...activeScenario,
                  infraMonitoring: {
                    ...(activeScenario.infraMonitoring || {
                      enabled: false,
                      exporterType: 'prometheus_node_exporter',
                      prometheusUrl: 'http://target-server:9100/metrics',
                      pollingIntervalSec: 2,
                    }),
                    enabled: e.target.checked,
                  },
                });
              }}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-[#252d40] peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-500"></div>
            <span className="ml-2 text-xs font-semibold text-slate-300">
              {activeScenario.infraMonitoring?.enabled ? 'Aktif' : 'Nonaktif'}
            </span>
          </label>
        </div>

        {activeScenario.infraMonitoring?.enabled && (
          <div className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-3 space-y-1">
                <label className="text-[11px] font-semibold text-slate-300">Exporter Type</label>
                <select
                  value={activeScenario.infraMonitoring?.exporterType || 'prometheus_node_exporter'}
                  onChange={(e) => {
                    setActiveScenario({
                      ...activeScenario,
                      infraMonitoring: {
                        ...(activeScenario.infraMonitoring || {
                          enabled: true,
                          prometheusUrl: 'http://target-server:9100/metrics',
                          pollingIntervalSec: 2,
                        }),
                        exporterType: e.target.value as any,
                      },
                    });
                  }}
                  className="w-full bg-[#1a1f2e] text-slate-200 border border-[#263045] rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-cyan-500 transition-colors"
                >
                  <option value="prometheus_node_exporter">Prometheus Node Exporter (:9100)</option>
                  <option value="spring_actuator">Spring Boot Actuator (:8080/actuator)</option>
                  <option value="custom_agent">Custom HTTP Metrics Agent</option>
                  <option value="simulated">Simulated Remote Server</option>
                </select>
              </div>

              <div className="md:col-span-7 space-y-1">
                <label className="text-[11px] font-semibold text-slate-300">Prometheus / Exporter Metrics Endpoint URL</label>
                <input
                  type="text"
                  value={activeScenario.infraMonitoring?.prometheusUrl || ''}
                  onChange={(e) => {
                    setActiveScenario({
                      ...activeScenario,
                      infraMonitoring: {
                        ...(activeScenario.infraMonitoring || {
                          enabled: true,
                          exporterType: 'prometheus_node_exporter',
                          pollingIntervalSec: 2,
                        }),
                        prometheusUrl: e.target.value,
                      },
                    });
                  }}
                  placeholder="http://192.168.1.50:9100/metrics atau https://api.prod.company.com/actuator/prometheus"
                  className="w-full bg-[#1a1f2e] text-cyan-300 font-mono border border-[#263045] rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-cyan-500 transition-colors"
                />
              </div>

              <div className="md:col-span-2 flex items-end">
                <button
                  type="button"
                  onClick={handleTestExporter}
                  disabled={testingExporter}
                  className="w-full flex items-center justify-center space-x-1.5 px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-semibold text-xs shadow-md transition-all"
                >
                  {testingExporter ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Activity className="w-3.5 h-3.5" />
                  )}
                  <span>Test Ping</span>
                </button>
              </div>
            </div>

            {exporterFeedback && (
              <div
                className={`p-2.5 rounded-lg border text-xs flex items-center space-x-2 ${exporterFeedback.success
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
              >
                {exporterFeedback.success ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                )}
                <span>{exporterFeedback.message}</span>
              </div>
            )}

            <div className="flex items-center space-x-2 text-[11px] text-slate-400 pt-1 border-t border-[#263045]/60">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400"></span>
              <span>
                Metrik Target Server akan direkam secara real-time ke monitoring & verdict, terpisah dari utilisasi resource tester laptop host.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Chained Multi-Step Builder & Visual Flow Diagram */}
      <div className="space-y-4">
        {/* Sticky Action Bar + Quick Step Navigator */}
        <div className="sticky top-16 z-20 bg-[#141721]/95 backdrop-blur-md border border-[#263045] rounded-2xl p-3 sm:p-4 shadow-xl space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center space-x-2">
              <Layers className="w-5 h-5 text-brand-400" />
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Test Scenario Steps ({activeScenario.steps.length})
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              {/* View Mode Toggle */}
              <div className="flex items-center space-x-1 bg-[#0e1119] p-1 rounded-xl border border-[#263045] text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setStepsViewMode('editor')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${stepsViewMode === 'editor'
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                    }`}
                >
                  Form Editor
                </button>
                <button
                  type="button"
                  onClick={() => setStepsViewMode('flowchart')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${stepsViewMode === 'flowchart'
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                    }`}
                >
                  Visual Flow Diagram
                </button>
              </div>

              {stepsViewMode === 'editor' && activeScenario.steps.length > 1 && (
                <button
                  type="button"
                  onClick={toggleCollapseAllSteps}
                  className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-[#1e2638] hover:bg-[#27324a] border border-[#32405d] text-xs font-semibold text-slate-200 transition-all"
                  title={allStepsCollapsed ? 'Buka semua step' : 'Ciutkan semua step agar mudah discroll'}
                >
                  {allStepsCollapsed ? (
                    <ChevronDown className="w-3.5 h-3.5 text-cyan-400" />
                  ) : (
                    <ChevronUp className="w-3.5 h-3.5 text-cyan-400" />
                  )}
                  <span>{allStepsCollapsed ? 'Expand All' : 'Collapse All'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleAddStep}
                className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-semibold text-white shadow-md shadow-brand-600/20 transition-all active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Step</span>
              </button>
            </div>
          </div>

          {/* Warning when ALL steps are marked Setup / Auth (1x) */}
          {stepsViewMode === 'editor' &&
            activeScenario.steps.length > 0 &&
            activeScenario.steps.every((s) => s.isSetupStep) && (
              <div className="flex items-center space-x-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/35 text-[11px] text-amber-200">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Semua step sedang dicentang <strong>Setup / Auth (1x)</strong>. Tambahkan Step fitur baru atau uncheck <strong>Setup / Auth (1x)</strong> jika memang ingin menguji beban endpoint tersebut.
                </span>
              </div>
            )}

          {/* Quick Jump Pills when > 1 step */}
          {stepsViewMode === 'editor' && activeScenario.steps.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pt-1 border-t border-[#222b3e]">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 shrink-0 mr-1">
                Quick Jump:
              </span>
              {activeScenario.steps.map((s, sIdx) => {
                const isCol = Boolean(collapsedSteps[s.id]);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => scrollToStep(s.id)}
                    title={`${s.method} ${s.url}`}
                    className={`shrink-0 flex items-center space-x-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-all ${
                      isCol
                        ? 'bg-[#1a2030]/60 border-[#263045] text-slate-400 hover:text-white hover:border-cyan-500/40'
                        : 'bg-[#1e2638] border-[#32405d] text-slate-200 hover:border-cyan-400/60'
                    }`}
                  >
                    <span className="font-mono font-bold text-cyan-400">{sIdx + 1}.</span>
                    <span className="text-[10px] font-mono text-amber-300">{s.method}</span>
                    <span className="max-w-[110px] truncate">{s.name || `Step ${sIdx + 1}`}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Visual Flow Diagram or Step Cards List */}
        {stepsViewMode === 'flowchart' ? (
          <VisualScenarioFlow
            scenario={activeScenario}
            onSelectStep={() => setStepsViewMode('editor')}
          />
        ) : (
          <div className="space-y-4">
            {activeScenario.steps.map((step, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === activeScenario.steps.length - 1;
              const isCollapsed = Boolean(collapsedSteps[step.id]);

              return (
                <div
                  key={step.id}
                  ref={(el) => {
                    stepCardRefs.current[step.id] = el;
                  }}
                  className="bg-[#1a2030] rounded-2xl border border-[#2a3348] p-4 sm:p-5 space-y-4 transition-all shadow-sm hover:border-[#384561] scroll-mt-44"
                >
                  {/* Step Header */}
                  <div className={`flex flex-wrap items-center justify-between gap-2 ${isCollapsed ? '' : 'pb-3 border-b border-[#263045]'}`}>
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleStepCollapse(step.id)}
                        title={isCollapsed ? 'Expand step' : 'Collapse step'}
                        className="w-6 h-6 rounded-lg bg-[#252d40] hover:bg-[#313c54] text-slate-300 flex items-center justify-center text-xs font-bold font-mono shrink-0 transition-colors"
                      >
                        {idx + 1}
                      </button>
                      <input
                        type="text"
                        value={step.name}
                        onChange={(e) => handleUpdateStep(idx, { name: e.target.value })}
                        placeholder="Step Name"
                        className="bg-transparent text-sm font-bold text-white border-b border-transparent hover:border-slate-600 focus:border-brand-500 focus:outline-none px-1 min-w-[120px]"
                      />
                      {step.isSetupStep && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                          SETUP 1x • NON-P95
                        </span>
                      )}
                      {!step.isSetupStep && step.excludeFromMetrics && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          EXCLUDED FROM P95
                        </span>
                      )}
                      {isCollapsed && (
                        <button
                          type="button"
                          onClick={() => toggleStepCollapse(step.id)}
                          className="flex items-center space-x-1.5 text-[11px] font-mono text-slate-400 hover:text-cyan-300 truncate max-w-[360px]"
                        >
                          <span className="px-1.5 py-0.5 rounded bg-[#141721] text-brand-300 font-bold">{step.method}</span>
                          <span className="truncate">{step.url}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label
                        title="Jalankan step ini 1x saja sebelum load test dimulai (cocok untuk Login ambil Bearer token) dan kecualikan dari hitungan P95/SLA"
                        className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-all ${
                          step.isSetupStep
                            ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-200'
                            : 'bg-[#141721] border-[#263045] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(step.isSetupStep)}
                          onChange={(e) =>
                            handleUpdateStep(idx, {
                              isSetupStep: e.target.checked,
                              excludeFromMetrics: e.target.checked ? true : step.excludeFromMetrics,
                            })
                          }
                          className="w-3.5 h-3.5 rounded border-slate-600 bg-[#141721] text-indigo-500 focus:ring-0"
                        />
                        <span>Setup / Auth (1x)</span>
                      </label>

                      <label
                        title="Tetap dijalankan saat load test, tapi tidak dihitung dalam kalkulasi P95, Avg Latency, RPS, & SLA"
                        className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-all ${
                          step.isSetupStep || step.excludeFromMetrics
                            ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                            : 'bg-[#141721] border-[#263045] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(step.isSetupStep || step.excludeFromMetrics)}
                          disabled={Boolean(step.isSetupStep)}
                          onChange={(e) => handleUpdateStep(idx, { excludeFromMetrics: e.target.checked })}
                          className="w-3.5 h-3.5 rounded border-slate-600 bg-[#141721] text-amber-500 focus:ring-0 disabled:opacity-60"
                        />
                        <span>Exclude dari P95</span>
                      </label>

                      <div className="flex items-center space-x-1 pl-1">
                        <button
                          type="button"
                          onClick={() => toggleStepCollapse(step.id)}
                          aria-label={isCollapsed ? 'Expand Step' : 'Collapse Step'}
                          title={isCollapsed ? 'Buka detail step' : 'Ciutkan detail step'}
                          className="p-1 rounded-lg text-cyan-400 hover:text-cyan-300 hover:bg-[#252d40]"
                        >
                          {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateStep(idx)}
                          aria-label="Duplicate Step"
                          title="Duplikat step ini"
                          className="p-1 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-[#252d40]"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isFirst}
                          onClick={() => handleMoveStep(idx, 'up')}
                          aria-label="Move Step Up"
                          title="Geser step ke atas"
                          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#252d40] disabled:opacity-30"
                        >
                          <ChevronUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={isLast}
                          onClick={() => handleMoveStep(idx, 'down')}
                          aria-label="Move Step Down"
                          title="Geser step ke bawah"
                          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#252d40] disabled:opacity-30"
                        >
                          <ChevronDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteStep(idx)}
                          disabled={activeScenario.steps.length <= 1}
                          aria-label="Delete Step"
                          title="Hapus step"
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 disabled:opacity-30"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <>
                      {/* HTTP Request Input */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
                    <div className="md:col-span-2">
                      <select
                        value={step.method}
                        onChange={(e) => handleUpdateStep(idx, { method: e.target.value as HttpMethod })}
                        aria-label="HTTP Method"
                        className="w-full bg-[#141721] text-xs font-bold text-brand-400 border border-[#263045] rounded-xl px-3 py-2.5 focus:outline-none focus:border-brand-500 font-mono"
                      >
                        <option value="GET">GET</option>
                        <option value="POST">POST</option>
                        <option value="PUT">PUT</option>
                        <option value="DELETE">DELETE</option>
                        <option value="PATCH">PATCH</option>
                      </select>
                    </div>

                    <div className="md:col-span-8">
                      <input
                        type="text"
                        value={step.url}
                        onChange={(e) => handleUpdateStep(idx, { url: e.target.value })}
                        placeholder="https://api.example.com/v1/resource/{{id}}"
                        className="w-full bg-[#141721] text-xs font-mono text-slate-200 border border-[#263045] rounded-xl px-3 py-2.5 focus:outline-none focus:border-brand-500"
                      />
                    </div>

                    <div className="md:col-span-2 flex items-center space-x-2">
                      <span className="text-[11px] text-slate-400">Think:</span>
                      <NumericInput
                        min={0}
                        max={60}
                        value={step.pacingSec}
                        onChange={(val) => handleUpdateStep(idx, { pacingSec: val })}
                        className="w-14 bg-[#141721] text-xs font-mono text-slate-200 border border-[#263045] rounded-lg px-2 py-1.5 focus:outline-none focus:border-brand-500"
                      />
                      <span className="text-[11px] text-slate-500">sec</span>
                    </div>
                  </div>

                  {/* Request Headers Editor */}
                  <div className="bg-[#141721] p-3.5 rounded-xl border border-[#263045] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center space-x-1.5 text-xs font-semibold text-slate-300">
                        <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Request Headers:</span>
                        <span className="text-[10px] text-slate-500 font-normal">
                          ({Object.keys(step.headers || {}).length} header)
                        </span>
                      </div>

                      <div className="flex items-center space-x-1.5">
                        {!Object.keys(step.headers || {}).some((k) => k.toLowerCase() === 'authorization') && (
                          <button
                            type="button"
                            onClick={() => {
                              const firstVar = activeScenario.steps
                                .slice(0, idx)
                                .flatMap((s) => s.extractors || [])
                                .map((e) => e.variableName)
                                .find(Boolean);
                              handleUpdateStep(idx, {
                                headers: {
                                  ...(step.headers || {}),
                                  Authorization: firstVar ? `Bearer {{${firstVar}}}` : 'Bearer PASTE_TOKEN_DISINI',
                                },
                              });
                            }}
                            className="px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-[10px] font-semibold text-cyan-300 transition-all"
                          >
                            + Bearer Auth
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            const existing = step.headers || {};
                            let n = Object.keys(existing).length + 1;
                            while (existing[`X-Header-${n}`] !== undefined) n++;
                            handleUpdateStep(idx, {
                              headers: { ...existing, [`X-Header-${n}`]: '' },
                            });
                          }}
                          className="flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[#252d40] hover:bg-[#2d374e] text-[11px] font-semibold text-cyan-300 transition-all"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Header</span>
                        </button>
                      </div>
                    </div>

                    {Object.keys(step.headers || {}).length === 0 ? (
                      <p className="text-[11px] text-slate-500 italic">
                        Belum ada custom header. Klik "+ Bearer Auth" untuk menambahkan Authorization token.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {Object.entries(step.headers || {}).map(([hKey, hVal], hIdx) => (
                          <div key={hIdx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={hKey}
                              onChange={(e) => {
                                const newKey = e.target.value;
                                const entries = Object.entries(step.headers || {});
                                const updatedHeaders: Record<string, string> = {};
                                entries.forEach(([k, v], i) => {
                                  updatedHeaders[i === hIdx ? newKey : k] = v;
                                });
                                handleUpdateStep(idx, { headers: updatedHeaders });
                              }}
                              placeholder="Header Key (e.g. Authorization)"
                              className="w-44 sm:w-52 bg-[#1b202e] text-cyan-300 border border-[#2b354b] rounded-lg px-2.5 py-1.5 text-[11px] font-mono focus:outline-none focus:border-cyan-500"
                            />
                            <input
                              type="text"
                              value={hVal}
                              onChange={(e) => {
                                const newVal = e.target.value;
                                const entries = Object.entries(step.headers || {});
                                const updatedHeaders: Record<string, string> = {};
                                entries.forEach(([k, v], i) => {
                                  updatedHeaders[k] = i === hIdx ? newVal : v;
                                });
                                handleUpdateStep(idx, { headers: updatedHeaders });
                              }}
                              placeholder="Header Value (e.g. Bearer {{auth_token}})"
                              className="flex-1 bg-[#1b202e] text-slate-200 border border-[#2b354b] rounded-lg px-2.5 py-1.5 text-[11px] font-mono focus:outline-none focus:border-cyan-500"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const entries = Object.entries(step.headers || {}).filter((_, i) => i !== hIdx);
                                handleUpdateStep(idx, { headers: Object.fromEntries(entries) });
                              }}
                              aria-label="Remove Header"
                              className="p-1.5 text-slate-400 hover:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Body editor if not GET */}
                  {step.method !== 'GET' && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-400">Request Body (JSON):</label>
                      <textarea
                        rows={3}
                        value={step.body || ''}
                        onChange={(e) => handleUpdateStep(idx, { body: e.target.value })}
                        placeholder='{ "userId": "{{auth_user}}", "quantity": 1 }'
                        className="w-full bg-[#141721] text-xs font-mono text-slate-200 border border-[#263045] rounded-xl p-3 focus:outline-none focus:border-brand-500 resize-y"
                      />
                    </div>
                  )}

                  {/* Available Variables from Previous Steps (Chained Flow Context) */}
                  {idx > 0 && (() => {
                    const availablePreviousVars = activeScenario.steps
                      .slice(0, idx)
                      .flatMap((s) => s.extractors || [])
                      .map((e) => e.variableName)
                      .filter(Boolean);

                    if (availablePreviousVars.length === 0) return null;

                    return (
                      <div className="flex flex-wrap items-center gap-1.5 p-2.5 bg-[#121622] rounded-xl border border-[#232b3d] text-[11px]">
                        <span className="text-slate-400 font-medium">
                          Variabel dari Step Sebelumnya (Klik untuk salin token):
                        </span>
                        {availablePreviousVars.map((v) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => handleCopyVar(v)}
                            title={`Klik untuk menyalin token {{${v}}}`}
                            className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-lg bg-[#1e2538] hover:bg-[#252f46] text-amber-300 font-mono text-[10px] border border-amber-500/25 active:scale-95 transition-all"
                          >
                            <span>{`{{${v}}}`}</span>
                            {copiedVar === v ? (
                              <Check className="w-2.5 h-2.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-2.5 h-2.5 text-slate-500" />
                            )}
                          </button>
                        ))}
                      </div>
                    );
                  })()}

                  {/* Variable Extractor Section */}
                  <div className="bg-[#141721] p-3.5 rounded-xl border border-[#263045] space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-1.5 text-xs font-semibold text-slate-300">
                        <Link className="w-3.5 h-3.5 text-brand-400" />
                        <span>Response Variable Extractors:</span>
                      </div>

                      <button
                        onClick={() => handleAddExtractor(idx)}
                        className="flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[#252d40] hover:bg-[#2d374e] text-[11px] font-semibold text-brand-300 transition-all"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Extract Variable</span>
                      </button>
                    </div>

                    {(!step.extractors || step.extractors.length === 0) && (
                      <p className="text-[11px] text-slate-500 italic">
                        No extractors. Add an extractor to capture tokens or IDs for subsequent steps.
                      </p>
                    )}

                    {step.extractors && step.extractors.length > 0 && (
                      <div className="space-y-2">
                        {step.extractors.map((ext, extIdx) => (
                          <div
                            key={ext.id}
                            className="flex flex-wrap md:flex-nowrap items-center gap-2 bg-[#1b202e] p-2 rounded-lg border border-[#2b354b] text-xs"
                          >
                            <select
                              value={ext.source}
                              onChange={(e) => {
                                const newExts = [...step.extractors!];
                                newExts[extIdx].source = e.target.value as any;
                                handleUpdateStep(idx, { extractors: newExts });
                              }}
                              aria-label="Extractor Source"
                              className="bg-[#141721] text-slate-300 border border-[#263045] rounded px-2 py-1 text-[11px]"
                            >
                              <option value="body_json">Body (JSONPath)</option>
                              <option value="header">Header</option>
                            </select>

                            <input
                              type="text"
                              value={ext.expression}
                              onChange={(e) => {
                                const newExts = [...step.extractors!];
                                newExts[extIdx].expression = e.target.value;
                                handleUpdateStep(idx, { extractors: newExts });
                              }}
                              placeholder={ext.source === 'body_json' ? 'data.token' : 'Set-Cookie'}
                              className="flex-1 bg-[#141721] text-slate-200 border border-[#263045] rounded px-2 py-1 font-mono text-[11px]"
                            />

                            <span className="text-slate-500 text-[10px]">as</span>

                            <input
                              type="text"
                              value={ext.variableName}
                              onChange={(e) => {
                                const newExts = [...step.extractors!];
                                newExts[extIdx].variableName = e.target.value;
                                handleUpdateStep(idx, { extractors: newExts });
                              }}
                              placeholder="authToken"
                              className="w-32 bg-[#141721] text-brand-300 font-mono border border-[#263045] rounded px-2 py-1 text-[11px]"
                            />

                            <button
                              onClick={() => handleRemoveExtractor(idx, extIdx)}
                              aria-label="Remove Extractor"
                              className="p-1 text-slate-400 hover:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Response Assertions & Validation Section */}
                  <div className="bg-[#141721] p-3.5 rounded-xl border border-[#263045] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center space-x-1.5 text-xs font-semibold text-slate-300">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Response Assertions & Functional Validation:</span>
                        <span className="text-[10px] text-slate-500 font-normal">({(step.assertions || []).length} rule)</span>
                      </div>

                      {/* Quick Presets & Add */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] text-slate-500 hidden sm:inline">Preset:</span>
                        <button
                          type="button"
                          onClick={() => handleAddAssertion(idx, {
                            id: `ast-${Date.now()}`,
                            type: 'status_code',
                            operator: 'equals',
                            expectedValue: '200',
                          })}
                          className="px-2 py-0.5 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono transition-all"
                        >
                          + 200 OK
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddAssertion(idx, {
                            id: `ast-${Date.now()}`,
                            type: 'response_time',
                            operator: 'less_than',
                            expectedValue: '500',
                          })}
                          className="px-2 py-0.5 rounded bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-mono transition-all"
                        >
                          + &lt;500ms
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddAssertion(idx, {
                            id: `ast-${Date.now()}`,
                            type: 'json_body',
                            property: 'success',
                            operator: 'equals',
                            expectedValue: 'true',
                          })}
                          className="px-2 py-0.5 rounded bg-brand-500/10 hover:bg-brand-500/20 text-brand-300 border border-brand-500/30 text-[10px] font-mono transition-all"
                        >
                          + success=true
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddAssertion(idx, {
                            id: `ast-${Date.now()}`,
                            type: 'status_code',
                            operator: 'equals',
                            expectedValue: '200',
                          })}
                          className="flex items-center space-x-1 px-2 py-0.5 rounded-lg bg-[#252d40] hover:bg-[#2d374e] text-[10px] font-semibold text-emerald-300 transition-all ml-1"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Custom</span>
                        </button>
                      </div>
                    </div>

                    {(!step.assertions || step.assertions.length === 0) && (
                      <p className="text-[11px] text-slate-500 italic">
                        Belum ada assertion. Assertion memvalidasi respon status code, latency threshold, atau data JSON secara otomatis saat load test dieksekusi.
                      </p>
                    )}

                    {step.assertions && step.assertions.length > 0 && (
                      <div className="space-y-2">
                        {step.assertions.map((ast, astIdx) => (
                          <div key={ast.id} className="flex flex-wrap items-center gap-2 bg-[#0c0e14] p-2 rounded-lg border border-[#1e2638] text-xs">
                            <select
                              value={ast.type}
                              onChange={(e) => {
                                const updated = [...step.assertions!];
                                updated[astIdx] = { ...updated[astIdx], type: e.target.value as any };
                                handleUpdateStep(idx, { assertions: updated });
                              }}
                              className="bg-[#141721] text-slate-300 border border-[#263045] rounded px-2 py-1 text-[11px]"
                            >
                              <option value="status_code">Status Code</option>
                              <option value="response_time">Response Time (ms)</option>
                              <option value="json_body">JSON Body Field</option>
                              <option value="header_value">Response Header</option>
                            </select>

                            {['json_body', 'header_value'].includes(ast.type) && (
                              <input
                                type="text"
                                value={ast.property || ''}
                                onChange={(e) => {
                                  const updated = [...step.assertions!];
                                  updated[astIdx] = { ...updated[astIdx], property: e.target.value };
                                  handleUpdateStep(idx, { assertions: updated });
                                }}
                                placeholder={ast.type === 'json_body' ? 'Property path (e.g. data.status)' : 'Header key (e.g. Content-Type)'}
                                className="flex-1 min-w-[120px] bg-[#141721] text-slate-200 border border-[#263045] rounded px-2 py-1 text-[11px] font-mono"
                              />
                            )}

                            <select
                              value={ast.operator}
                              onChange={(e) => {
                                const updated = [...step.assertions!];
                                updated[astIdx] = { ...updated[astIdx], operator: e.target.value as any };
                                handleUpdateStep(idx, { assertions: updated });
                              }}
                              className="bg-[#141721] text-slate-300 border border-[#263045] rounded px-2 py-1 text-[11px]"
                            >
                              <option value="equals">Equals (==)</option>
                              <option value="not_equals">Not Equals (!=)</option>
                              <option value="contains">Contains</option>
                              <option value="less_than">Less Than (&lt;)</option>
                              <option value="greater_than">Greater Than (&gt;)</option>
                              <option value="exists">Exists</option>
                            </select>

                            <input
                              type="text"
                              value={ast.expectedValue}
                              onChange={(e) => {
                                const updated = [...step.assertions!];
                                updated[astIdx] = { ...updated[astIdx], expectedValue: e.target.value };
                                handleUpdateStep(idx, { assertions: updated });
                              }}
                              placeholder="Nilai target (e.g. 200, 500, true)"
                              className="flex-1 min-w-[100px] bg-[#141721] text-emerald-300 font-mono border border-[#263045] rounded px-2 py-1 text-[11px]"
                            />

                            <button
                              type="button"
                              onClick={() => handleRemoveAssertion(idx, ast.id)}
                              aria-label="Remove Assertion"
                              className="p-1 text-slate-400 hover:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}

            {/* Bottom Dynamic Add Step Button */}
            <button
              type="button"
              onClick={handleAddStep}
              className="w-full py-3.5 px-4 rounded-2xl border-2 border-dashed border-[#2d3a55] hover:border-brand-500/70 bg-[#141721]/60 hover:bg-[#1a2235] text-slate-300 hover:text-white flex items-center justify-center space-x-2 text-xs font-bold transition-all group"
            >
              <Plus className="w-4 h-4 text-brand-400 group-hover:scale-110 transition-transform" />
              <span>Tambah Step Baru (#{activeScenario.steps.length + 1})</span>
            </button>
          </div>
        )}
      </div>

      {/* Import Postman / cURL Modal */}
      <ImportScenarioModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={handleImportScenario}
        currentStepCount={activeScenario.steps.length}
      />
    </div>
  );
};

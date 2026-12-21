import React, { useState, useEffect, useMemo } from 'react';
import {
  FileCode2,
  Play,
  Trash2,
  FolderOpen,
  Search,
  RefreshCw,
  Code,
  Copy,
  Check,
  Clock,
  Layers,
  Zap,
  BookmarkPlus,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from 'lucide-react';
import { SavedScriptEntry, TestScenario } from '../types';
import * as api from '../services/api';

interface ScriptLibraryPageProps {
  activeScenario: TestScenario;
  onLoadToWorkspace: (scenario: TestScenario) => void;
  onLaunchScript: (scenario: TestScenario) => void;
  isLaunching: boolean;
}

export const ScriptLibraryPage: React.FC<ScriptLibraryPageProps> = ({
  activeScenario,
  onLoadToWorkspace,
  onLaunchScript,
  isLaunching,
}) => {
  const [scripts, setScripts] = useState<SavedScriptEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [originFilter, setOriginFilter] = useState<'all' | 'executed' | 'created'>('all');
  const [expandedCodeId, setExpandedCodeId] = useState<string | null>(null);
  const [codeLang, setCodeLang] = useState<Record<string, 'k6' | 'locust'>>({});
  const [expandedStepsId, setExpandedStepsId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [snapshotFeedback, setSnapshotFeedback] = useState(false);

  const fetchScripts = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.getSavedScripts();
      setScripts(Array.isArray(list) ? list : []);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat daftar script tersimpan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchScripts();
  }, []);

  const handleSaveCurrentWorkspace = async () => {
    setSavingSnapshot(true);
    try {
      await api.saveScriptToLibrary(activeScenario);
      await fetchScripts();
      setSnapshotFeedback(true);
      setTimeout(() => setSnapshotFeedback(false), 2000);
    } catch (err: any) {
      alert(`Gagal menyimpan ke Script Library: ${err.message}`);
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await api.deleteSavedScript(id);
      setScripts((prev) => prev.filter((s) => s.id !== id));
      setConfirmDeleteId(null);
    } catch (err: any) {
      alert(`Gagal menghapus script: ${err.message}`);
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyCode = (id: string, code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const toScenarioPayload = (entry: SavedScriptEntry): TestScenario => ({
    id: entry.scenarioId || entry.id,
    name: entry.name,
    description: entry.description,
    engine: entry.engine,
    runnerMode: entry.runnerMode,
    flowType: entry.flowType,
    traffic: JSON.parse(JSON.stringify(entry.traffic)),
    sla: JSON.parse(JSON.stringify(entry.sla)),
    failFast: entry.failFast,
    steps: JSON.parse(JSON.stringify(entry.steps || [])),
    dataFeeder: entry.dataFeeder ? JSON.parse(JSON.stringify(entry.dataFeeder)) : undefined,
    infraMonitoring: entry.infraMonitoring ? JSON.parse(JSON.stringify(entry.infraMonitoring)) : undefined,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  });

  const filteredScripts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scripts.filter((s) => {
      if (originFilter === 'executed' && s.origin !== 'executed') return false;
      if (originFilter === 'created' && s.origin === 'executed') return false;
      if (!q) return true;
      const inName = s.name.toLowerCase().includes(q);
      const inDesc = (s.description || '').toLowerCase().includes(q);
      const inEngine = s.engine.toLowerCase().includes(q);
      const inSteps = (s.steps || []).some(
        (st) =>
          st.url.toLowerCase().includes(q) ||
          st.name.toLowerCase().includes(q) ||
          st.method.toLowerCase().includes(q),
      );
      return inName || inDesc || inEngine || inSteps;
    });
  }, [scripts, searchQuery, originFilter]);

  const methodBadgeColor = (method: string) => {
    switch (method.toUpperCase()) {
      case 'GET':
        return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
      case 'POST':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
      case 'PUT':
      case 'PATCH':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
      case 'DELETE':
        return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
      default:
        return 'bg-slate-500/15 text-slate-300 border-slate-500/30';
    }
  };

  const formatTimestamp = (iso?: string) => {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-6">
      {/* Top Header Card */}
      <div className="bg-[#1a2030] p-4 sm:p-6 rounded-2xl border border-[#2a3348] shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#263045]">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
              <FileCode2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                  Saved Script &amp; Endpoint Library
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-mono">
                  {scripts.length} Tersimpan
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Seluruh skenario, endpoint, payload, dan script (k6 / Locust) yang pernah dibuat atau dijalankan tersimpan permanen di server lokal.
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={fetchScripts}
              disabled={loading}
              className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-[#232b3f] hover:bg-[#2b354e] border border-[#34405d] text-xs font-semibold text-slate-200 transition-all active:scale-95"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-300 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleSaveCurrentWorkspace}
              disabled={savingSnapshot}
              className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all active:scale-95 ${
                snapshotFeedback
                  ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                  : 'bg-brand-600 hover:bg-brand-500 border-brand-500 text-white shadow-md shadow-brand-600/20'
              }`}
            >
              {snapshotFeedback ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Saved to Library!</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>{savingSnapshot ? 'Saving...' : 'Save Current Workspace'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama script, URL endpoint, method (POST/GET), atau engine..."
              className="w-full bg-[#141721] text-slate-200 border border-[#2a3348] focus:border-cyan-500 rounded-xl pl-9 pr-4 py-2 text-xs focus:outline-none transition-colors"
            />
          </div>

          <div className="flex items-center space-x-1 bg-[#141721] p-1 rounded-xl border border-[#263045] shrink-0">
            {([
              { id: 'all', label: 'Semua Script' },
              { id: 'executed', label: 'Pernah Dijalankan' },
              { id: 'created', label: 'Draft / Tersimpan' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setOriginFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  originFilter === tab.id
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center space-x-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Script Cards List */}
      {loading && scripts.length === 0 ? (
        <div className="bg-[#1a2030] p-12 rounded-2xl border border-[#2a3348] text-center text-slate-400 text-sm">
          Memuat daftar script tersimpan...
        </div>
      ) : filteredScripts.length === 0 ? (
        <div className="bg-[#1a2030] p-12 rounded-2xl border border-[#2a3348] text-center space-y-2">
          <FileCode2 className="w-10 h-10 text-slate-600 mx-auto" />
          <div className="text-sm font-semibold text-slate-300">
            Belum ada script yang cocok
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Setiap skenario yang Anda buat, simpan, atau jalankan dari Workspace akan otomatis tersimpan permanen di sini meskipun server localhost dimatikan.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredScripts.map((entry) => {
            const activeCodeLang = codeLang[entry.id] || (entry.engine === 'locust' ? 'locust' : 'k6');
            const displayCode = activeCodeLang === 'locust' ? entry.locustCode : entry.k6Code;
            const isCodeOpen = expandedCodeId === entry.id;
            const isStepsOpen = expandedStepsId === entry.id;
            const isConfirmingDelete = confirmDeleteId === entry.id;

            return (
              <div
                key={entry.id}
                className="bg-[#1a2030] rounded-2xl border border-[#2a3348] hover:border-[#37435e] transition-all overflow-hidden shadow-md"
              >
                <div className="p-4 sm:p-5 space-y-4">
                  {/* Card Top Row: Title + Badges + Actions */}
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-white tracking-tight truncate">
                          {entry.name}
                        </h3>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase font-mono bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                          {entry.engine} • {entry.runnerMode}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase font-mono bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                          {entry.steps?.length || 0} Endpoint{(entry.steps?.length || 0) > 1 ? 's' : ''}
                        </span>
                        {entry.origin === 'executed' ? (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold font-mono bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                            Executed {entry.runCount || 1}x
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold font-mono bg-slate-700/60 text-slate-300 border border-slate-600/50">
                            Saved Preset
                          </span>
                        )}
                      </div>

                      {entry.description && (
                        <p className="text-xs text-slate-400">{entry.description}</p>
                      )}

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 font-mono">
                        <span className="flex items-center space-x-1">
                          <Zap className="w-3 h-3 text-amber-400" />
                          <span>
                            {entry.traffic.targetVUs} VUs • {entry.traffic.durationSec}s ({entry.traffic.type})
                          </span>
                        </span>
                        <span className="flex items-center space-x-1">
                          <Layers className="w-3 h-3 text-cyan-400" />
                          <span>{entry.flowType === 'chained' ? 'Chained Flow' : 'Single Flow'}</span>
                        </span>
                        <span className="flex items-center space-x-1">
                          <Clock className="w-3 h-3 text-slate-400" />
                          <span>
                            {entry.lastRunAt
                              ? `Terakhir Run: ${formatTimestamp(entry.lastRunAt)}`
                              : `Diperbarui: ${formatTimestamp(entry.updatedAt)}`}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onLaunchScript(toScenarioPayload(entry))}
                        disabled={isLaunching}
                        className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 text-xs font-bold text-white shadow-md shadow-brand-600/20 transition-all active:scale-95 disabled:opacity-50"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Run Now</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onLoadToWorkspace(toScenarioPayload(entry))}
                        className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-[#232b3f] hover:bg-[#2b354e] border border-[#34405d] text-xs font-semibold text-slate-200 transition-all active:scale-95"
                      >
                        <FolderOpen className="w-3.5 h-3.5 text-cyan-400" />
                        <span>Load ke Workspace</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedCodeId(isCodeOpen ? null : entry.id)}
                        className={`flex items-center space-x-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all active:scale-95 ${
                          isCodeOpen
                            ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                            : 'bg-[#232b3f] hover:bg-[#2b354e] border-[#34405d] text-slate-200'
                        }`}
                      >
                        <Code className="w-3.5 h-3.5 text-indigo-400" />
                        <span>{isCodeOpen ? 'Tutup Script' : 'Lihat Script'}</span>
                      </button>

                      {isConfirmingDelete ? (
                        <div className="flex items-center space-x-1.5 bg-rose-950/50 border border-rose-500/50 px-2 py-1 rounded-xl">
                          <button
                            type="button"
                            onClick={() => handleDelete(entry.id)}
                            disabled={deletingId === entry.id}
                            className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold transition-colors"
                          >
                            {deletingId === entry.id ? 'Menghapus...' : 'Ya, Hapus'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 rounded-lg text-slate-300 hover:text-white text-[11px] font-semibold"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(entry.id)}
                          title="Hapus script ini dari library"
                          className="p-2 rounded-xl bg-[#232b3f] hover:bg-rose-500/20 border border-[#34405d] hover:border-rose-500/40 text-slate-400 hover:text-rose-400 transition-all active:scale-95"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Endpoints Preview Bar */}
                  <div className="bg-[#141721] rounded-xl border border-[#263045] p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Daftar Endpoint &amp; Payload ({entry.steps?.length || 0} Step)
                      </span>
                      {(entry.steps?.length || 0) > 2 && (
                        <button
                          type="button"
                          onClick={() => setExpandedStepsId(isStepsOpen ? null : entry.id)}
                          className="flex items-center space-x-1 text-[11px] text-cyan-400 hover:text-cyan-300 font-semibold"
                        >
                          <span>{isStepsOpen ? 'Ringkas' : `Lihat semua (${entry.steps.length})`}</span>
                          {isStepsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      {(isStepsOpen ? entry.steps : (entry.steps || []).slice(0, 2)).map((st, sIdx) => (
                        <div
                          key={st.id || sIdx}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#181d2b] border border-[#232b3d] text-xs font-mono"
                        >
                          <div className="flex items-center space-x-2 min-w-0">
                            <span className="text-[10px] text-slate-500 shrink-0">#{sIdx + 1}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border shrink-0 ${methodBadgeColor(
                                st.method,
                              )}`}
                            >
                              {st.method}
                            </span>
                            <span className="text-slate-300 font-sans font-semibold truncate max-w-[160px]">
                              {st.name}
                            </span>
                            <span className="text-cyan-300 truncate">{st.url}</span>
                          </div>
                          <div className="flex items-center space-x-2 shrink-0 text-[10px] text-slate-400">
                            {st.body && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">
                                Payload JSON
                              </span>
                            )}
                            {st.extractors && st.extractors.length > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
                                {st.extractors.length} Extractor
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                      {!isStepsOpen && (entry.steps?.length || 0) > 2 && (
                        <div className="text-[11px] text-slate-500 font-mono pl-1">
                          + {entry.steps.length - 2} endpoint lainnya tersimpan...
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Expandable Generated Script Preview */}
                  {isCodeOpen && (
                    <div className="bg-[#0e1118] rounded-xl border border-[#263045] overflow-hidden">
                      <div className="px-3.5 py-2 bg-[#141824] border-b border-[#263045] flex items-center justify-between">
                        <div className="flex items-center space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setCodeLang({ ...codeLang, [entry.id]: 'k6' })}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold transition-all ${
                              activeCodeLang === 'k6'
                                ? 'bg-brand-600 text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            k6 (run_script.js)
                          </button>
                          <button
                            type="button"
                            onClick={() => setCodeLang({ ...codeLang, [entry.id]: 'locust' })}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold transition-all ${
                              activeCodeLang === 'locust'
                                ? 'bg-emerald-600 text-white'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            Locust (locustfile.py)
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCopyCode(entry.id, displayCode)}
                          className="flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[#1e2536] hover:bg-[#273046] text-[11px] font-semibold text-slate-200 border border-[#34405d]"
                        >
                          {copiedId === entry.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-300">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy Script</span>
                            </>
                          )}
                        </button>
                      </div>

                      <pre className="p-3.5 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-80 leading-relaxed">
                        {displayCode}
                      </pre>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

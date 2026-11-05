import React, { useState, useEffect } from 'react';
import {
  Flame,
  Zap,
  Sliders,
  AlertTriangle,
  Server,
  Plus,
  Trash2,
  Copy,
  Check,
  Play,
  RotateCcw,
  Code,
  ShieldAlert,
  Clock,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import * as api from '../services/api';

interface MockEndpoint {
  id: string;
  name: string;
  method: string;
  path: string;
  statusCode: number;
  delayMs: number;
  responseBody: string;
}

interface ChaosConfig {
  enabled: boolean;
  latencyJitterMs: number;
  packetDropRatePct: number;
  mockEndpoints: MockEndpoint[];
}

export const ChaosSandboxPage: React.FC = () => {
  const [config, setConfig] = useState<ChaosConfig>({
    enabled: false,
    latencyJitterMs: 0,
    packetDropRatePct: 0,
    mockEndpoints: [],
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // New Mock Form Modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newMockName, setNewMockName] = useState('');
  const [newMockMethod, setNewMockMethod] = useState('POST');
  const [newMockPath, setNewMockPath] = useState('/custom-service');
  const [newMockStatus, setNewMockStatus] = useState(200);
  const [newMockDelay, setNewMockDelay] = useState(100);
  const [newMockBody, setNewMockBody] = useState(
    JSON.stringify({ status: 'OK', data: { id: 12345 } }, null, 2),
  );

  // Test Ping Result
  const [pingResult, setPingResult] = useState<{ id: string; status: number; duration: number } | null>(null);

  const fetchConfig = async () => {
    setIsLoading(true);
    try {
      const data = await api.getChaosConfig();
      setConfig(data);
    } catch (err) {
      console.error('Failed to fetch chaos config:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchConfig();
  }, []);

  const handleSaveChaos = async (updated: Partial<ChaosConfig>) => {
    setIsSaving(true);
    try {
      const saved = await api.updateChaosConfig(updated);
      setConfig(saved);
      setFeedback('Konfigurasi Chaos berhasil diperbarui!');
      setTimeout(() => setFeedback(null), 2500);
    } catch {
      setFeedback('Gagal menyimpan konfigurasi');
      setTimeout(() => setFeedback(null), 2500);
    } finally {
      setIsSaving(false);
    }
  };

  const handleApplyPreset = (preset: { jitter: number; drop: number }) => {
    const updated = {
      ...config,
      enabled: preset.jitter > 0 || preset.drop > 0,
      latencyJitterMs: preset.jitter,
      packetDropRatePct: preset.drop,
    };
    setConfig(updated);
    handleSaveChaos(updated);
  };

  const handleAddMock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMockPath.trim()) return;

    try {
      const added = await api.addMockEndpoint({
        name: newMockName.trim() || 'Custom Mock API',
        method: newMockMethod,
        path: newMockPath.startsWith('/') ? newMockPath : `/${newMockPath}`,
        statusCode: Number(newMockStatus),
        delayMs: Number(newMockDelay),
        responseBody: newMockBody,
      });

      setConfig((prev) => ({
        ...prev,
        mockEndpoints: [...prev.mockEndpoints, added],
      }));
      setShowAddModal(false);
      setFeedback('Mock endpoint berhasil ditambahkan!');
      setTimeout(() => setFeedback(null), 2500);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteMock = async (id: string) => {
    try {
      await api.deleteMockEndpoint(id);
      setConfig((prev) => ({
        ...prev,
        mockEndpoints: prev.mockEndpoints.filter((m) => m.id !== id),
      }));
    } catch (err) {
      console.error(err);
    }
  };

  const handleCopyCurl = (ep: MockEndpoint) => {
    const curl = `curl -X ${ep.method} "http://localhost:3001/api/mock${ep.path}" -H "Content-Type: application/json"`;
    navigator.clipboard.writeText(curl);
    setCopiedId(ep.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const handlePingTest = async (ep: MockEndpoint) => {
    const start = Date.now();
    try {
      const res = await fetch(`http://localhost:3001/api/mock${ep.path}`, {
        method: ep.method,
        headers: { 'Content-Type': 'application/json' },
      });
      const duration = Date.now() - start;
      setPingResult({ id: ep.id, status: res.status, duration });
      setTimeout(() => setPingResult(null), 3500);
    } catch {
      setPingResult({ id: ep.id, status: 0, duration: Date.now() - start });
      setTimeout(() => setPingResult(null), 3500);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-6">
      {/* Header */}
      <div className="bg-[#1a2030] p-4 sm:p-6 rounded-2xl border border-[#2a3348] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <Flame className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Resilience &amp; Reliability Sandbox
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight mt-0.5">
            Chaos Engineering &amp; Mock API Server
          </h1>
          <p className="text-xs text-slate-400">
            Uji ketahanan sistem terhadap latensi buatan, simulasi kegagalan acak, dan isolasi pengujian menggunakan mock endpoint.
          </p>
        </div>

        <div className="flex items-center space-x-3 self-start md:self-auto">
          {config.enabled ? (
            <div className="flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold text-xs">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
              </span>
              <span>CHAOS INJECTION: AKTIF</span>
            </div>
          ) : (
            <div className="flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-[#141721] border border-[#2a3348] text-slate-400 font-semibold text-xs">
              <span className="w-2 h-2 rounded-full bg-slate-500"></span>
              <span>CHAOS: NON-AKTIF</span>
            </div>
          )}

          <button
            onClick={() => handleSaveChaos({ enabled: !config.enabled })}
            disabled={isSaving}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-md active:scale-95 ${
              config.enabled
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-amber-500 hover:bg-amber-400 text-slate-950 font-black'
            }`}
          >
            {config.enabled ? 'Nonaktifkan Chaos' : 'Nyalakan Chaos Engine'}
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs rounded-xl flex items-center space-x-2 animate-fadeIn font-semibold">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Section 1: Chaos Network & Failure Injector */}
      <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#263045] pb-3">
          <div className="flex items-center space-x-2">
            <Sliders className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
              Network Jitter &amp; Failure Injection
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Mempengaruhi pemrosesan mock endpoints dan respons runner
          </span>
        </div>

        {/* Sliders Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Latency Jitter */}
          <div className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                <span>Artificial Latency Jitter (Delay Acak)</span>
              </label>
              <span className="font-mono text-cyan-300 font-bold text-xs bg-cyan-950/40 px-2 py-0.5 rounded border border-cyan-800/40">
                +{config.latencyJitterMs} ms
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1500}
              step={50}
              value={config.latencyJitterMs}
              onChange={(e) => setConfig({ ...config, latencyJitterMs: Number(e.target.value) })}
              className="w-full accent-cyan-400 cursor-pointer h-2 bg-[#1c2333] rounded-lg"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
              <span>0ms (No Delay)</span>
              <span>500ms (Slow 4G)</span>
              <span>1500ms (High Latency)</span>
            </div>
          </div>

          {/* Packet Drop / Error Rate */}
          <div className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                <span>Simulated Failure Rate (HTTP 503/504)</span>
              </label>
              <span className="font-mono text-rose-300 font-bold text-xs bg-rose-950/40 px-2 py-0.5 rounded border border-rose-800/40">
                {config.packetDropRatePct}% Failure
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={25}
              step={1}
              value={config.packetDropRatePct}
              onChange={(e) => setConfig({ ...config, packetDropRatePct: Number(e.target.value) })}
              className="w-full accent-rose-400 cursor-pointer h-2 bg-[#1c2333] rounded-lg"
            />
            <div className="flex justify-between text-[10px] text-slate-500 font-mono">
              <span>0% (100% Sukses)</span>
              <span>10% (Flaky Network)</span>
              <span>25% (Overload Outage)</span>
            </div>
          </div>
        </div>

        {/* Quick Presets */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-slate-400 font-medium mr-1">Profil Simulasi Cepat:</span>
          {[
            { label: 'Fiber Optic Bersih', jitter: 0, drop: 0 },
            { label: 'Koneksi Seluler 4G (+150ms, 2%)', jitter: 150, drop: 2 },
            { label: 'Satelit / Cross-Continent (+500ms, 5%)', jitter: 500, drop: 5 },
            { label: 'Kondisi Bencana / Black Swan (+1000ms, 15%)', jitter: 1000, drop: 15 },
          ].map((preset, pIdx) => (
            <button
              key={pIdx}
              type="button"
              onClick={() => handleApplyPreset(preset)}
              className="px-2.5 py-1 rounded-lg bg-[#141721] hover:bg-[#1f2638] text-slate-300 border border-[#2a3348] text-xs font-medium transition-colors"
            >
              {preset.label}
            </button>
          ))}

          <button
            onClick={() =>
              handleSaveChaos({
                latencyJitterMs: config.latencyJitterMs,
                packetDropRatePct: config.packetDropRatePct,
              })
            }
            className="ml-auto px-3.5 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs transition-colors"
          >
            Simpan Parameter
          </button>
        </div>
      </div>

      {/* Section 2: Mock API Server Directory */}
      <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#263045] pb-3">
          <div>
            <div className="flex items-center space-x-2">
              <Server className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
                Built-in Mock API Server ({config.mockEndpoints.length} Endpoint)
              </h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Gunakan URL lokal <code className="text-cyan-300 font-mono">http://localhost:3001/api/mock/...</code> pada skenario pengujian untuk isolasi total
            </p>
          </div>

          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs shadow-md transition-all active:scale-95 self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Mock Endpoint</span>
          </button>
        </div>

        {/* Mock Endpoints List */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {config.mockEndpoints.map((ep) => {
            return (
              <div
                key={ep.id}
                className="bg-[#141721] p-4 rounded-xl border border-[#263045] space-y-3 relative group"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                        ep.method === 'POST'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                      }`}
                    >
                      {ep.method}
                    </span>
                    <span className="font-bold text-xs text-white">{ep.name}</span>
                  </div>

                  <button
                    onClick={() => handleDeleteMock(ep.id)}
                    className="text-slate-500 hover:text-rose-400 p-1 rounded transition-colors"
                    title="Hapus Mock Endpoint"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="text-xs font-mono text-cyan-300 bg-[#10131d] px-2.5 py-1.5 rounded-lg border border-[#232b3d] truncate">
                    http://localhost:3001/api/mock{ep.path}
                  </div>
                  <div className="flex items-center space-x-3 text-[11px] text-slate-400 font-mono pt-1">
                    <span>Status: <strong className="text-emerald-400">{ep.statusCode}</strong></span>
                    <span>•</span>
                    <span>Delay: <strong className="text-slate-300">{ep.delayMs}ms</strong></span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between pt-2 border-t border-[#202738] text-xs">
                  <button
                    type="button"
                    onClick={() => handleCopyCurl(ep)}
                    className="flex items-center space-x-1 text-slate-400 hover:text-slate-200 transition-colors text-[11px]"
                  >
                    {copiedId === ep.id ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedId === ep.id ? 'Tersalin!' : 'Salin cURL'}</span>
                  </button>

                  <div className="flex items-center space-x-2">
                    {pingResult && pingResult.id === ep.id && (
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          pingResult.status > 0
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-rose-500/20 text-rose-400'
                        }`}
                      >
                        {pingResult.status > 0 ? `HTTP ${pingResult.status} (${pingResult.duration}ms)` : 'ERR'}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => handlePingTest(ep)}
                      className="inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg bg-[#1f2638] hover:bg-[#28324a] text-cyan-300 text-[11px] font-semibold transition-all active:scale-95"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Test Ping</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Mock Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-lg bg-[#181d2a] rounded-2xl border border-[#2e384e] shadow-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-white tracking-tight">
              Tambah Mock Endpoint Baru
            </h3>

            <form onSubmit={handleAddMock} className="space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="text-slate-300 font-semibold">Nama Mock Endpoint:</label>
                <input
                  type="text"
                  value={newMockName}
                  onChange={(e) => setNewMockName(e.target.value)}
                  placeholder="Misal: Mock User Auth API"
                  className="w-full bg-[#121622] text-slate-200 border border-[#2a3348] rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-brand-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-slate-300 font-semibold">HTTP Method:</label>
                  <select
                    value={newMockMethod}
                    onChange={(e) => setNewMockMethod(e.target.value)}
                    className="w-full bg-[#121622] text-slate-200 border border-[#2a3348] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-brand-500"
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="DELETE">DELETE</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-slate-300 font-semibold">Path Endpoint:</label>
                  <input
                    type="text"
                    value={newMockPath}
                    onChange={(e) => setNewMockPath(e.target.value)}
                    placeholder="/v1/checkout"
                    className="w-full bg-[#121622] text-slate-200 border border-[#2a3348] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-brand-500"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-slate-300 font-semibold">HTTP Status Code:</label>
                  <input
                    type="number"
                    value={newMockStatus}
                    onChange={(e) => setNewMockStatus(Number(e.target.value))}
                    className="w-full bg-[#121622] text-slate-200 border border-[#2a3348] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-brand-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-slate-300 font-semibold">Delay Waktu (ms):</label>
                  <input
                    type="number"
                    value={newMockDelay}
                    onChange={(e) => setNewMockDelay(Number(e.target.value))}
                    className="w-full bg-[#121622] text-slate-200 border border-[#2a3348] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-semibold">Response JSON Body:</label>
                <textarea
                  rows={4}
                  value={newMockBody}
                  onChange={(e) => setNewMockBody(e.target.value)}
                  className="w-full bg-[#121622] text-slate-200 font-mono text-[11px] border border-[#2a3348] rounded-xl p-3 focus:outline-none focus:border-brand-500 resize-y"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-[#263045]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-400 hover:text-white font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold transition-all shadow-md"
                >
                  Simpan Mock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};


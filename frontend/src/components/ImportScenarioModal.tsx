import React, { useState, useId } from 'react';
import {
  X,
  Upload,
  FileCode,
  Terminal,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Layers,
  Copy,
  Plus,
} from 'lucide-react';
import { TestStep, HttpMethod } from '../types';

interface ImportScenarioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (steps: TestStep[], scenarioName?: string, mode?: 'replace' | 'append') => void;
  currentStepCount: number;
}

export function parseCurlCommand(curlText: string): TestStep | null {
  const clean = curlText.trim();
  if (!clean.toLowerCase().includes('curl')) return null;

  // Extract Method
  let method: HttpMethod = 'GET';
  const methodMatch = clean.match(/-X\s+([A-Z]+)/i) || clean.match(/--request\s+([A-Z]+)/i);
  if (methodMatch) {
    const m = methodMatch[1].toUpperCase();
    if (['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(m)) {
      method = m as HttpMethod;
    }
  } else if (clean.includes('-d ') || clean.includes('--data') || clean.includes('--data-raw')) {
    method = 'POST';
  }

  // Extract URL
  let url = '';
  const urlMatch = clean.match(/curl\s+(?:-[^\s]+\s+)*(?:'([^']+)'|"([^"]+)"|([^\s\\]+))/i);
  if (urlMatch) {
    url = urlMatch[1] || urlMatch[2] || urlMatch[3] || '';
  }
  if (!url.startsWith('http')) {
    const fallbackUrl = clean.match(/https?:\/\/[^\s'"\\]+/i);
    if (fallbackUrl) url = fallbackUrl[0];
  }

  // Extract Headers
  const headers: Record<string, string> = {};
  const headerRegex = /(?:-H|--header)\s+(?:'([^']+)'|"([^"]+)")/g;
  let hMatch;
  while ((hMatch = headerRegex.exec(clean)) !== null) {
    const headerStr = hMatch[1] || hMatch[2] || '';
    const colonIdx = headerStr.indexOf(':');
    if (colonIdx > 0) {
      const k = headerStr.substring(0, colonIdx).trim();
      const v = headerStr.substring(colonIdx + 1).trim();
      headers[k] = v;
    }
  }

  // Extract Body
  let body: string | undefined = undefined;
  const bodyMatch = clean.match(/(?:-d|--data|--data-raw)\s+(?:'([\s\S]*?)'|"([\s\S]*?)")/);
  if (bodyMatch) {
    body = bodyMatch[1] || bodyMatch[2];
  }

  let stepName = 'cURL Endpoint';
  if (url) {
    try {
      const parsedUrl = new URL(url);
      stepName = `${method} ${parsedUrl.pathname}`;
    } catch {
      stepName = `${method} Endpoint`;
    }
  }

  return {
    id: `step-${Date.now()}`,
    name: stepName,
    method,
    url: url || 'https://api.example.com',
    headers: Object.keys(headers).length > 0 ? headers : { 'Accept': 'application/json' },
    body,
    pacingSec: 1,
    extractors: [],
  };
}

export function parsePostmanCollection(jsonStr: string): { scenarioName: string; steps: TestStep[] } | null {
  try {
    const data = JSON.parse(jsonStr);
    const collectionName = data.info?.name || 'Imported Postman Collection';

    function extractItems(items: any[]): any[] {
      let results: any[] = [];
      if (!Array.isArray(items)) return results;
      for (const it of items) {
        if (it.request) {
          results.push(it);
        } else if (Array.isArray(it.item)) {
          results = results.concat(extractItems(it.item));
        }
      }
      return results;
    }

    const rawItems = extractItems(data.item || []);
    if (rawItems.length === 0) return null;

    const steps: TestStep[] = rawItems.map((it, idx) => {
      const req = it.request;
      const mRaw = (req.method || 'GET').toUpperCase();
      const method: HttpMethod = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'].includes(mRaw)
        ? (mRaw as HttpMethod)
        : 'GET';

      let url = '';
      if (typeof req.url === 'string') {
        url = req.url;
      } else if (req.url && typeof req.url === 'object') {
        url = req.url.raw || '';
        if (!url && req.url.host) {
          const proto = req.url.protocol || 'https';
          const host = Array.isArray(req.url.host) ? req.url.host.join('.') : req.url.host;
          const path = Array.isArray(req.url.path) ? req.url.path.join('/') : (req.url.path || '');
          url = `${proto}://${host}/${path}`;
        }
      }

      const headers: Record<string, string> = {};
      if (Array.isArray(req.header)) {
        req.header.forEach((h: any) => {
          if (!h.disabled && h.key) {
            headers[h.key] = h.value || '';
          }
        });
      }

      let body: string | undefined = undefined;
      if (req.body) {
        if (req.body.mode === 'raw' && req.body.raw) {
          body = req.body.raw;
        } else if (req.body.mode === 'urlencoded' && Array.isArray(req.body.urlencoded)) {
          const params = new URLSearchParams();
          req.body.urlencoded.forEach((p: any) => {
            if (!p.disabled && p.key) params.append(p.key, p.value || '');
          });
          body = params.toString();
          if (!headers['Content-Type']) {
            headers['Content-Type'] = 'application/x-www-form-urlencoded';
          }
        }
      }

      return {
        id: `step-${Date.now()}-${idx}`,
        name: it.name || `${method} Step ${idx + 1}`,
        method,
        url: url || 'https://api.example.com',
        headers: Object.keys(headers).length > 0 ? headers : { 'Accept': 'application/json' },
        body,
        pacingSec: 1,
        extractors: [],
      };
    });

    return {
      scenarioName: collectionName,
      steps,
    };
  } catch {
    return null;
  }
}

export const ImportScenarioModal: React.FC<ImportScenarioModalProps> = ({
  isOpen,
  onClose,
  onImport,
  currentStepCount,
}) => {
  const [activeTab, setActiveTab] = useState<'curl' | 'postman'>('curl');
  const [curlText, setCurlText] = useState('');
  const [postmanJson, setPostmanJson] = useState('');
  const [importMode, setImportMode] = useState<'replace' | 'append'>('replace');
  const [usePostmanName, setUsePostmanName] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  // Parsed results
  let parsedSteps: TestStep[] = [];
  let parsedScenarioName = '';

  if (activeTab === 'curl') {
    if (curlText.trim()) {
      const step = parseCurlCommand(curlText);
      if (step) {
        parsedSteps = [step];
      }
    }
  } else {
    if (postmanJson.trim()) {
      const res = parsePostmanCollection(postmanJson);
      if (res) {
        parsedSteps = res.steps;
        parsedScenarioName = res.scenarioName;
      }
    }
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (text) {
        setPostmanJson(text);
        setErrorMsg(null);
      }
    };
    reader.onerror = () => {
      setErrorMsg('Gagal membaca file JSON.');
    };
    reader.readAsText(file);
  };

  const handleExecuteImport = () => {
    if (parsedSteps.length === 0) {
      setErrorMsg(
        activeTab === 'curl'
          ? 'Perintah cURL tidak valid atau URL tidak ditemukan.'
          : 'File / JSON Postman tidak valid atau tidak memiliki request.',
      );
      return;
    }

    onImport(
      parsedSteps,
      usePostmanName && parsedScenarioName ? parsedScenarioName : undefined,
      importMode,
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
      <div className="w-full max-w-2xl bg-[#181d2a] rounded-2xl border border-[#2e384e] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-5 border-b border-[#263045] flex items-center justify-between bg-[#151925]">
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Upload className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">Import API Scenario</h2>
              <p className="text-xs text-slate-400">
                Impor endpoint pengujian langsung dari cURL atau Postman Collection (v2.1)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#252d42] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Tabs */}
        <div className="flex border-b border-[#263045] bg-[#121622] px-5 pt-3 space-x-2">
          <button
            onClick={() => {
              setActiveTab('curl');
              setErrorMsg(null);
            }}
            className={`pb-3 px-3 text-xs font-bold flex items-center space-x-2 border-b-2 transition-all ${
              activeTab === 'curl'
                ? 'border-brand-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-cyan-400" />
            <span>cURL Command</span>
          </button>
          <button
            onClick={() => {
              setActiveTab('postman');
              setErrorMsg(null);
            }}
            className={`pb-3 px-3 text-xs font-bold flex items-center space-x-2 border-b-2 transition-all ${
              activeTab === 'postman'
                ? 'border-brand-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileCode className="w-3.5 h-3.5 text-amber-400" />
            <span>Postman Collection v2.1</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          {errorMsg && (
            <div className="flex items-center space-x-2 p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {activeTab === 'curl' ? (
            <div className="space-y-2">
              <label className="text-slate-300 font-semibold block">
                Tempel (Paste) Perintah cURL Lengkap:
              </label>
              <textarea
                value={curlText}
                onChange={(e) => {
                  setCurlText(e.target.value);
                  setErrorMsg(null);
                }}
                rows={5}
                placeholder={`curl -X POST "https://api.example.com/v1/auth/login" \\\n  -H "Content-Type: application/json" \\\n  -d '{"username": "tester", "password": "secret"}'`}
                className="w-full bg-[#121622] text-slate-200 font-mono text-[11px] p-3 rounded-xl border border-[#2a3348] focus:outline-none focus:border-brand-500 leading-relaxed resize-y"
              />
              <p className="text-[11px] text-slate-400">
                Mendukung flag <code className="text-cyan-400">-X / --request</code>,{' '}
                <code className="text-cyan-400">-H / --header</code>, dan{' '}
                <code className="text-cyan-400">-d / --data / --data-raw</code>.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* File upload picker */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-[#121622] border border-[#2a3348]">
                <div className="flex items-center space-x-2.5">
                  <div className="p-2 rounded-lg bg-slate-800 text-amber-400 border border-slate-700">
                    <FileCode className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-semibold text-slate-200 block">Upload File .json Postman</span>
                    <span className="text-[11px] text-slate-400 block">Ekspor dari Postman: Export Collection v2.1</span>
                  </div>
                </div>

                <label className="cursor-pointer inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold text-xs transition-colors self-start sm:self-auto">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Pilih File .json</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="text-slate-300 font-semibold block">
                  Atau Tempel (Paste) Raw JSON Postman Collection:
                </label>
                <textarea
                  value={postmanJson}
                  onChange={(e) => {
                    setPostmanJson(e.target.value);
                    setErrorMsg(null);
                  }}
                  rows={4}
                  placeholder='{ "info": { "name": "Auth Flow API" }, "item": [ ... ] }'
                  className="w-full bg-[#121622] text-slate-200 font-mono text-[11px] p-3 rounded-xl border border-[#2a3348] focus:outline-none focus:border-brand-500 resize-y"
                />
              </div>

              {parsedScenarioName && (
                <label className="flex items-center space-x-2 text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={usePostmanName}
                    onChange={(e) => setUsePostmanName(e.target.checked)}
                    className="rounded border-[#2a3348] text-brand-600 focus:ring-0"
                  />
                  <span>Gunakan nama koleksi Postman sebagai nama skenario: <strong>{parsedScenarioName}</strong></span>
                </label>
              )}
            </div>
          )}

          {/* Parsed Steps Preview Card */}
          {parsedSteps.length > 0 && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2 animate-fadeIn">
              <div className="flex items-center justify-between text-emerald-300 font-semibold text-xs">
                <div className="flex items-center space-x-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Ditemukan {parsedSteps.length} Endpoint Siap Impor</span>
                </div>
                {parsedScenarioName && (
                  <span className="text-[11px] text-emerald-400 font-normal">
                    Koleksi: {parsedScenarioName}
                  </span>
                )}
              </div>

              <div className="max-h-36 overflow-y-auto divide-y divide-emerald-500/20 bg-[#121622]/80 rounded-lg border border-emerald-500/20">
                {parsedSteps.map((step, sIdx) => (
                  <div key={sIdx} className="px-3 py-2 flex items-center justify-between text-[11px]">
                    <div className="flex items-center space-x-2 min-w-0">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono ${
                          step.method === 'GET'
                            ? 'bg-blue-500/20 text-blue-400'
                            : step.method === 'POST'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : step.method === 'DELETE'
                            ? 'bg-rose-500/20 text-rose-400'
                            : 'bg-amber-500/20 text-amber-400'
                        }`}
                      >
                        {step.method}
                      </span>
                      <span className="font-semibold text-slate-200 truncate">{step.name}</span>
                    </div>
                    <span className="font-mono text-slate-400 truncate max-w-xs ml-2 text-[10px]">
                      {step.url}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Import Strategy Option */}
          <div className="p-3.5 rounded-xl bg-[#141721] border border-[#263045] space-y-2">
            <span className="text-slate-300 font-semibold block">Tindakan Impor:</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setImportMode('replace')}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  importMode === 'replace'
                    ? 'bg-brand-600/20 border-brand-500 text-white'
                    : 'bg-[#1b202e] border-[#2b354b] text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="font-bold text-xs flex items-center space-x-1.5">
                  <span>Gantikan Langkah Skenario</span>
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  Menghapus {currentStepCount} langkah lama dan menggantinya dengan hasil impor
                </span>
              </button>

              <button
                type="button"
                onClick={() => setImportMode('append')}
                className={`p-2.5 rounded-xl border text-left transition-all ${
                  importMode === 'append'
                    ? 'bg-brand-600/20 border-brand-500 text-white'
                    : 'bg-[#1b202e] border-[#2b354b] text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="font-bold text-xs flex items-center space-x-1.5">
                  <span>Tambahkan ke Langkah Skenario (Append)</span>
                </div>
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  Menyambungkan hasil impor ke akhir langkah yang sudah ada (Chained)
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-[#263045] bg-[#151925] flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-slate-400 hover:text-white hover:bg-[#252d42] font-semibold text-xs transition-colors"
          >
            Batal
          </button>

          <button
            type="button"
            onClick={handleExecuteImport}
            disabled={parsedSteps.length === 0}
            className="flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-xs shadow-md shadow-brand-600/30 transition-all active:scale-95"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>
              {parsedSteps.length > 0
                ? `Impor ${parsedSteps.length} Endpoint Sekarang`
                : 'Impor Skenario'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};


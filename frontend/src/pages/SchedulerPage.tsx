import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  Play,
  Trash2,
  Plus,
  CheckCircle2,
  AlertOctagon,
  Copy,
  Terminal,
  Power,
  RefreshCw,
  Bell,
  Sparkles,
  Zap,
} from 'lucide-react';
import { TestSchedule, TestScenario } from '../types';
import * as api from '../services/api';

interface SchedulerPageProps {
  scenarios: TestScenario[];
  onTriggerTest: (scenario: TestScenario) => void;
}

export const SchedulerPage: React.FC<SchedulerPageProps> = ({
  scenarios,
  onTriggerTest,
}) => {
  const [schedules, setSchedules] = useState<TestSchedule[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [webhookScenarioId, setWebhookScenarioId] = useState<string>(
    scenarios[0]?.id || '',
  );
  const [webhookTriggering, setWebhookTriggering] = useState(false);
  const [toast, setToast] = useState<{ message: string; success: boolean } | null>(null);

  // New schedule form state
  const [name, setName] = useState('');
  const [scenarioId, setScenarioId] = useState(scenarios[0]?.id || '');
  const [cronExpression, setCronExpression] = useState('0 2 * * *');
  const [notifyTelegram, setNotifyTelegram] = useState(true);

  const cronPresets = [
    { label: 'Setiap 15 Menit', value: '*/15 * * * *' },
    { label: 'Setiap Jam (Smoke Test)', value: '0 * * * *' },
    { label: 'Setiap Hari jam 02:00 WIB (Nightly Soak)', value: '0 2 * * *' },
    { label: 'Setiap Senin jam 08:00 WIB (Weekly Capacity)', value: '0 8 * * 1' },
    { label: 'Custom Cron Expression', value: 'custom' },
  ];

  const fetchSchedules = async () => {
    try {
      setIsLoading(true);
      const data = await api.getSchedules();
      setSchedules(data);
    } catch (err: any) {
      console.error('Failed to load schedules:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSchedules();
  }, []);

  useEffect(() => {
    if (scenarios.length > 0 && !webhookScenarioId) {
      setWebhookScenarioId(scenarios[0].id);
    }
    if (scenarios.length > 0 && !scenarioId) {
      setScenarioId(scenarios[0].id);
    }
  }, [scenarios]);

  const showToast = (message: string, success: boolean) => {
    setToast({ message, success });
    setTimeout(() => setToast(null), 4000);
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Nama jadwal tidak boleh kosong.', false);
      return;
    }
    try {
      await api.createSchedule({
        name,
        scenarioId,
        cronExpression,
        notifyTelegram,
      });
      setIsModalOpen(false);
      setName('');
      fetchSchedules();
      showToast('Jadwal pengujian baru berhasil disimpan!', true);
    } catch (err: any) {
      showToast(`Gagal membuat jadwal: ${err.message}`, false);
    }
  };

  const handleToggle = async (id: string) => {
    try {
      const updated = await api.toggleSchedule(id);
      setSchedules((prev) => prev.map((s) => (s.id === id ? updated : s)));
      showToast(
        `Jadwal ${updated.enabled ? 'diaktifkan' : 'dinonaktifkan'}`,
        true,
      );
    } catch (err: any) {
      showToast(`Gagal toggle jadwal: ${err.message}`, false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Apakah Anda yakin ingin menghapus jadwal pengujian ini?')) return;
    try {
      await api.deleteSchedule(id);
      setSchedules((prev) => prev.filter((s) => s.id !== id));
      showToast('Jadwal berhasil dihapus.', true);
    } catch (err: any) {
      showToast(`Gagal menghapus jadwal: ${err.message}`, false);
    }
  };

  const handleRunNow = async (schedule: TestSchedule) => {
    const sc = scenarios.find((s) => s.id === schedule.scenarioId);
    if (!sc) {
      showToast('Skenario yang ditautkan pada jadwal ini tidak ditemukan.', false);
      return;
    }

    setRunningId(schedule.id);
    try {
      await api.runScheduleNow(schedule.id);
      showToast(`Load test "${schedule.name}" sedang berjalan!`, true);
      onTriggerTest(sc);
    } catch (err: any) {
      showToast(`Gagal menjalankan jadwal: ${err.message}`, false);
    } finally {
      setRunningId(null);
    }
  };

  const handleTriggerWebhookNow = async () => {
    if (!webhookScenarioId) return;
    const targetScenario = scenarios.find((s) => s.id === webhookScenarioId);
    if (!targetScenario) return;

    setWebhookTriggering(true);
    try {
      await api.triggerWebhook(webhookScenarioId, 'Dashboard UI Webhook Test');
      showToast(`Webhook berhasil men-trigger load test: ${targetScenario.name}`, true);
      onTriggerTest(targetScenario);
    } catch (err: any) {
      showToast(`Gagal trigger webhook: ${err.message}`, false);
    } finally {
      setWebhookTriggering(false);
    }
  };

  const webhookCurlSnippet = `curl -X POST http://localhost:3002/api/tests/trigger/${webhookScenarioId || '<scenarioId>'} \\
  -H "Content-Type: application/json" \\
  -d '{"caller": "CI/CD GitHub Actions"}'`;

  const copyToClipboard = () => {
    navigator.clipboard.writeText(webhookCurlSnippet);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2500);
  };

  const activeSchedulesCount = schedules.filter((s) => s.enabled).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6 sm:space-y-8 animate-fadeIn">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#1a2030] p-5 sm:p-6 rounded-2xl border border-[#2a3348] shadow-xl">
        <div className="flex items-center space-x-3.5">
          <div className="p-3 rounded-xl bg-brand-500/10 border border-brand-500/30 text-brand-400">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight font-sans">
                Automated Test Scheduler &amp; CI/CD Webhook
              </h1>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-brand-500/20 text-brand-300 border border-brand-500/30 hidden sm:inline-block">
                CRON DAEMON
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Jadwalkan eksekusi load testing berkala dan integrasikan webhook trigger ke pipeline CI/CD (GitHub Actions / GitLab CI).
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={fetchSchedules}
            disabled={isLoading}
            className="p-2.5 rounded-xl bg-[#232b3f] hover:bg-[#2b354e] border border-[#34405d] text-slate-300 transition-all active:scale-95 disabled:opacity-50"
            title="Refresh Jadwal"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-cyan-400' : ''}`} />
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold text-white shadow-lg shadow-brand-600/30 transition-all active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Jadwal Baru</span>
          </button>
        </div>
      </div>

      {/* Top Metrics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 rounded-xl bg-[#181d2a] border border-[#2a3348] space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>Jadwal Aktif</span>
            <Power className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-2xl font-black font-mono text-emerald-400">
            {activeSchedulesCount} <span className="text-xs text-slate-500 font-normal">/ {schedules.length}</span>
          </div>
          <div className="text-[11px] text-slate-400">Otomasi aktif memeriksa setiap menit</div>
        </div>

        <div className="p-4 rounded-xl bg-[#181d2a] border border-[#2a3348] space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>Total Jadwal</span>
            <Clock className="w-3.5 h-3.5 text-brand-400" />
          </div>
          <div className="text-2xl font-black font-mono text-white">{schedules.length}</div>
          <div className="text-[11px] text-slate-400">Tersimpan di disk local backend</div>
        </div>

        <div className="p-4 rounded-xl bg-[#181d2a] border border-[#2a3348] space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>Notifikasi Telegram</span>
            <Bell className="w-3.5 h-3.5 text-cyan-400" />
          </div>
          <div className="text-2xl font-black font-mono text-cyan-400">AKTIF</div>
          <div className="text-[11px] text-slate-400">Kirim otomatis ke Group Volt Test</div>
        </div>

        <div className="p-4 rounded-xl bg-[#181d2a] border border-[#2a3348] space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>CI/CD Webhook</span>
            <Zap className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-2xl font-black font-mono text-amber-400">READY</div>
          <div className="text-[11px] text-slate-400">Mendukung GitHub, GitLab, Jenkins</div>
        </div>
      </div>

      {/* CI/CD Webhook Trigger Box */}
      <div className="bg-[#181d2a] rounded-2xl border border-[#2a3348] p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center space-x-2.5">
            <Terminal className="w-5 h-5 text-cyan-400" />
            <h2 className="text-sm sm:text-base font-bold text-white">
              CI/CD Pipeline Webhook Integration (cURL Trigger)
            </h2>
          </div>
          <div className="flex items-center space-x-2">
            <label className="text-xs text-slate-400 font-medium">Pilih Skenario:</label>
            <select
              value={webhookScenarioId}
              onChange={(e) => setWebhookScenarioId(e.target.value)}
              className="bg-[#141721] border border-[#2a3348] rounded-lg px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-brand-500 font-mono"
            >
              {scenarios.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.name} ({sc.engine.toUpperCase()})
                </option>
              ))}
            </select>
          </div>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Gunakan perintah cURL di bawah ini pada pipeline automation (GitHub Actions, GitLab CI, Bitbucket Pipelines) untuk memicu pengujian beban secara headless dan menerima laporan otomatis di Telegram:
        </p>

        <div className="relative bg-[#10131d] rounded-xl border border-[#232b3d] p-3.5 font-mono text-xs text-cyan-300 overflow-x-auto">
          <pre className="whitespace-pre-wrap">{webhookCurlSnippet}</pre>
          <div className="mt-3 sm:mt-0 sm:absolute sm:top-3 sm:right-3 flex items-center space-x-2">
            <button
              onClick={copyToClipboard}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-[#1f2638] hover:bg-[#28324a] text-slate-200 border border-[#34405d] text-[11px] font-semibold transition-all active:scale-95"
            >
              {copiedWebhook ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                  <span>Salin cURL</span>
                </>
              )}
            </button>

            <button
              onClick={handleTriggerWebhookNow}
              disabled={webhookTriggering}
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-bold shadow-md shadow-cyan-600/20 transition-all active:scale-95 disabled:opacity-50"
            >
              {webhookTriggering ? (
                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current" />
              )}
              <span>Trigger Sekarang</span>
            </button>
          </div>
        </div>
      </div>

      {/* Schedules List Table */}
      <div className="bg-[#181d2a] rounded-2xl border border-[#2a3348] overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-[#263045] flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center space-x-2">
            <Clock className="w-4 h-4 text-brand-400" />
            <span>Daftar Jadwal Pengujian Otomatis</span>
          </h2>
          <span className="text-xs text-slate-400 font-mono">
            {schedules.length} Terdaftar
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#141721] text-slate-400 border-b border-[#263045] uppercase text-[10px] tracking-wider font-mono">
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Nama Jadwal</th>
                <th className="py-3 px-4">Target Skenario</th>
                <th className="py-3 px-4">Ekspresi Cron</th>
                <th className="py-3 px-4">Notifikasi Telegram</th>
                <th className="py-3 px-4">Terakhir Dijalankan</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232b3d] text-slate-300">
              {schedules.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500 italic">
                    Belum ada jadwal tersimpan. Klik "Buat Jadwal Baru" untuk mulai.
                  </td>
                </tr>
              ) : (
                schedules.map((schedule) => {
                  const isRunningThis = runningId === schedule.id;
                  return (
                    <tr key={schedule.id} className="hover:bg-[#1f2638]/50 transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <button
                          onClick={() => handleToggle(schedule.id)}
                          className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase transition-all ${
                            schedule.enabled
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/30'
                              : 'bg-slate-800 text-slate-400 border border-slate-700 hover:bg-slate-750'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              schedule.enabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                            }`}
                          />
                          <span>{schedule.enabled ? 'AKTIF' : 'NONAKTIF'}</span>
                        </button>
                      </td>

                      <td className="py-3.5 px-4 font-semibold text-white whitespace-nowrap">
                        {schedule.name}
                      </td>

                      <td className="py-3.5 px-4 text-cyan-300 font-medium">
                        {schedule.scenarioName}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-slate-300">
                        <span className="px-2 py-0.5 rounded bg-[#10131d] border border-[#263045] text-amber-300">
                          {schedule.cronExpression}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        {schedule.notifyTelegram ? (
                          <span className="inline-flex items-center space-x-1 text-cyan-400 font-semibold text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Grup Telegram</span>
                          </span>
                        ) : (
                          <span className="text-slate-500 text-[11px]">Dinonaktifkan</span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 text-slate-400 font-mono text-[11px]">
                        {schedule.lastRunAt
                          ? new Date(schedule.lastRunAt).toLocaleString('id-ID')
                          : 'Belum pernah'}
                      </td>

                      <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          onClick={() => handleRunNow(schedule)}
                          disabled={isRunningThis}
                          className="px-2.5 py-1 rounded-lg bg-brand-600 hover:bg-brand-500 text-white font-semibold text-[11px] transition-all inline-flex items-center space-x-1 disabled:opacity-50"
                          title="Jalankan load test sekarang"
                        >
                          {isRunningThis ? (
                            <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <Play className="w-3 h-3 fill-current" />
                          )}
                          <span>Run Now</span>
                        </button>

                        <button
                          onClick={() => handleDelete(schedule.id)}
                          className="p-1 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                          title="Hapus Jadwal"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Create New Schedule */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1a2030] border border-[#2a3348] rounded-2xl w-full max-w-lg p-6 shadow-2xl space-y-5 animate-scaleUp">
            <div className="flex items-center justify-between pb-3 border-b border-[#263045]">
              <div className="flex items-center space-x-2.5">
                <Calendar className="w-5 h-5 text-brand-400" />
                <h3 className="text-base font-bold text-white">Buat Jadwal Load Testing Baru</h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateSchedule} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Nama Jadwal:</label>
                <input
                  type="text"
                  required
                  placeholder="Misal: Nightly Resilience Benchmark - Production"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#141721] border border-[#2a3348] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-500 font-sans"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Target Skenario:</label>
                <select
                  value={scenarioId}
                  onChange={(e) => setScenarioId(e.target.value)}
                  className="w-full bg-[#141721] border border-[#2a3348] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-brand-500"
                >
                  {scenarios.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name} ({sc.traffic.targetVUs} VUs • {sc.traffic.durationSec}s)
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">Frekuensi Eksekusi (Cron):</label>
                <div className="grid grid-cols-1 gap-1.5 mb-2">
                  {cronPresets.map((preset) => (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => {
                        if (preset.value !== 'custom') {
                          setCronExpression(preset.value);
                        }
                      }}
                      className={`text-left px-3 py-2 rounded-lg text-xs border transition-all ${
                        cronExpression === preset.value
                          ? 'bg-brand-600/20 text-brand-300 border-brand-500/50 font-semibold'
                          : 'bg-[#141721] text-slate-400 border-[#263045] hover:bg-[#1a2030]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    required
                    value={cronExpression}
                    onChange={(e) => setCronExpression(e.target.value)}
                    className="w-full bg-[#141721] border border-[#2a3348] rounded-xl px-3 py-2 text-xs text-amber-300 font-mono focus:outline-none focus:border-brand-500"
                    placeholder="* * * * *"
                  />
                </div>
                <p className="text-[10px] text-slate-400">
                  Format: <code>menit jam hari-bulan bulan hari-minggu</code> (contoh: <code>0 2 * * *</code> = Jam 02:00 WIB)
                </p>
              </div>

              <div className="flex items-center space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="notifyTelegram"
                  checked={notifyTelegram}
                  onChange={(e) => setNotifyTelegram(e.target.checked)}
                  className="rounded bg-[#141721] border-[#2a3348] text-brand-600 focus:ring-0 w-4 h-4"
                />
                <label htmlFor="notifyTelegram" className="text-xs text-slate-300 cursor-pointer">
                  Kirimkan notifikasi dan laporan ke grup Telegram (-1004432762043)
                </label>
              </div>

              <div className="flex items-center justify-end space-x-2 pt-3 border-t border-[#263045]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-[#232b3f] transition-all"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-xs font-bold text-white shadow-lg shadow-brand-600/30 transition-all active:scale-95"
                >
                  Simpan Jadwal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast Alert */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 px-4 py-3 rounded-xl border shadow-2xl flex items-center space-x-2.5 text-xs font-medium transition-all animate-bounce ${
            toast.success
              ? 'bg-slate-900 border-emerald-500/60 text-emerald-200'
              : 'bg-rose-950/90 border-rose-500/50 text-rose-200'
          }`}
        >
          {toast.success ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};

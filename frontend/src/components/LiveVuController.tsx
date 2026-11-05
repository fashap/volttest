import React, { useState } from 'react';
import {
  Zap,
  Sliders,
  TrendingUp,
  TrendingDown,
  Flame,
  Check,
  Activity,
  Plus,
  Minus,
} from 'lucide-react';
import * as api from '../services/api';

interface LiveVuControllerProps {
  executionId: string;
  currentVUs: number;
}

export const LiveVuController: React.FC<LiveVuControllerProps> = ({
  executionId,
  currentVUs,
}) => {
  const [sliderVal, setSliderVal] = useState<number>(currentVUs || 50);
  const [isUpdating, setIsUpdating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleApplyDelta = async (delta: number) => {
    setIsUpdating(true);
    try {
      const res = await api.scaleVUs(executionId, { delta });
      setSliderVal(res.currentVUs);
      setFeedback(`Target disesuaikan menjadi ${res.currentVUs} VUs`);
      setTimeout(() => setFeedback(null), 2500);
    } catch {
      setFeedback('Gagal mengubah VUs');
      setTimeout(() => setFeedback(null), 2500);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleApplyExact = async (val: number) => {
    setIsUpdating(true);
    try {
      const res = await api.scaleVUs(executionId, { targetVUs: val });
      setSliderVal(res.currentVUs);
      setFeedback(`Target disetel ke ${res.currentVUs} VUs`);
      setTimeout(() => setFeedback(null), 2500);
    } catch {
      setFeedback('Gagal mengubah VUs');
      setTimeout(() => setFeedback(null), 2500);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleTriggerSpike = async () => {
    setIsUpdating(true);
    try {
      await api.scaleVUs(executionId, { delta: 50, spikeSec: 10 });
      setFeedback('⚡ Instant Spike (+50 VUs) aktif selama 10 detik!');
      setTimeout(() => setFeedback(null), 3500);
    } catch {
      setFeedback('Gagal memicu spike');
      setTimeout(() => setFeedback(null), 2500);
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="bg-[#181d2c] border border-cyan-500/40 rounded-2xl p-4 sm:p-5 shadow-xl shadow-cyan-950/30 space-y-4 print:hidden animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#2a364d] pb-3">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
            <Zap className="w-4 h-4 fill-current" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h3 className="text-sm font-bold text-white tracking-tight">
                Dynamic VU Live Throttle Control
              </h3>
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500"></span>
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Sesuaikan kapasitas beban Virtual User secara langsung tanpa perlu menghentikan pengujian
            </p>
          </div>
        </div>

        {feedback && (
          <div className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-lg bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-xs font-semibold animate-fadeIn self-start sm:self-auto">
            <Check className="w-3.5 h-3.5 text-cyan-400" />
            <span>{feedback}</span>
          </div>
        )}
      </div>

      {/* Control Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        {/* Current VU Display */}
        <div className="lg:col-span-3 flex items-center space-x-3 bg-[#111522] p-3 rounded-xl border border-[#26334a]">
          <Activity className="w-5 h-5 text-cyan-400 shrink-0" />
          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
              Beban Aktif Saat Ini
            </span>
            <div className="flex items-baseline space-x-1.5">
              <span className="text-xl font-black font-mono text-white">
                {currentVUs || sliderVal}
              </span>
              <span className="text-xs text-cyan-400 font-bold">VUs</span>
            </div>
          </div>
        </div>

        {/* Quick Delta Buttons */}
        <div className="lg:col-span-5 flex flex-wrap items-center gap-1.5">
          {[-25, -10, 10, 25, 50].map((delta) => (
            <button
              key={delta}
              type="button"
              disabled={isUpdating}
              onClick={() => handleApplyDelta(delta)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold font-mono transition-all border active:scale-95 disabled:opacity-50 ${
                delta > 0
                  ? 'bg-cyan-500/10 hover:bg-cyan-500/20 border-cyan-500/30 text-cyan-300'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-300'
              }`}
            >
              {delta > 0 ? `+${delta}` : delta} VUs
            </button>
          ))}
        </div>

        {/* Instant Spike Burst */}
        <div className="lg:col-span-4 flex justify-start lg:justify-end">
          <button
            type="button"
            disabled={isUpdating}
            onClick={handleTriggerSpike}
            className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 hover:from-amber-400 hover:to-rose-400 text-slate-950 font-black text-xs shadow-lg shadow-amber-500/20 transition-all active:scale-95 disabled:opacity-50 w-full sm:w-auto justify-center"
          >
            <Flame className="w-4 h-4 fill-current" />
            <span>Instant Spike (+50 VUs • 10s)</span>
          </button>
        </div>
      </div>

      {/* Slider Row */}
      <div className="space-y-1.5 pt-1 border-t border-[#232d3f]">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>Geser untuk target VU presisi:</span>
          <span className="font-mono text-cyan-300 font-bold">{sliderVal} VUs</span>
        </div>
        <div className="flex items-center space-x-3">
          <span className="text-[10px] font-mono text-slate-500">5</span>
          <input
            type="range"
            min={5}
            max={300}
            step={5}
            value={sliderVal}
            onChange={(e) => setSliderVal(Number(e.target.value))}
            onMouseUp={() => handleApplyExact(sliderVal)}
            onTouchEnd={() => handleApplyExact(sliderVal)}
            className="flex-1 accent-cyan-400 cursor-pointer h-2 bg-[#101420] rounded-lg"
          />
          <span className="text-[10px] font-mono text-slate-500">300</span>
          <button
            type="button"
            onClick={() => handleApplyExact(sliderVal)}
            disabled={isUpdating}
            className="px-3 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs transition-colors shrink-0"
          >
            Terapkan
          </button>
        </div>
      </div>
    </div>
  );
};


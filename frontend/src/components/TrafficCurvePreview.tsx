import React from 'react';
import { TrafficShapingConfig } from '../types';

interface TrafficCurvePreviewProps {
  config: TrafficShapingConfig;
}

export const TrafficCurvePreview: React.FC<TrafficCurvePreviewProps> = ({ config }) => {
  const { type, targetVUs, durationSec, rampUpSec = 10 } = config;
  const width = 460;
  const height = 120;
  const padding = 24;

  const innerW = width - padding * 2;
  const innerH = height - padding * 2;

  // Generate SVG path points
  let points: [number, number][] = [];

  if (type === 'constant') {
    points = [
      [0, innerH],
      [innerW * 0.05, 0],
      [innerW * 0.95, 0],
      [innerW, innerH],
    ];
  } else if (type === 'ramp_up') {
    const rampRatio = Math.min(0.5, rampUpSec / durationSec);
    points = [
      [0, innerH],
      [innerW * rampRatio, 0],
      [innerW * 0.9, 0],
      [innerW, innerH],
    ];
  } else if (type === 'spike') {
    points = [
      [0, innerH],
      [innerW * 0.15, innerH * 0.6],
      [innerW * 0.25, 0],
      [innerW * 0.45, 0],
      [innerW * 0.55, innerH * 0.5],
      [innerW * 0.9, innerH * 0.5],
      [innerW, innerH],
    ];
  } else if (type === 'breakpoint') {
    const stepsCount = 5;
    points = [[0, innerH]];
    for (let s = 1; s <= stepsCount; s++) {
      const xStart = (innerW * (s - 1)) / stepsCount;
      const xEnd = (innerW * s) / stepsCount;
      const yStep = innerH - (innerH * s) / stepsCount;
      points.push([xStart, yStep]);
      points.push([xEnd, yStep]);
    }
    points.push([innerW, 0]);
  }

  const pathD = points.reduce((acc, [x, y], idx) => {
    return `${acc} ${idx === 0 ? 'M' : 'L'} ${x + padding} ${y + padding}`;
  }, '');

  const areaD = `${pathD} L ${points[points.length - 1][0] + padding} ${height - padding} L ${padding} ${height - padding} Z`;

  return (
    <div className="bg-[#141824] rounded-xl p-3 border border-[#263045] relative overflow-hidden">
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-slate-400 font-medium">Visual Load Curve Profile:</span>
        <span className="text-brand-400 font-semibold font-mono">
          {type === 'breakpoint'
            ? `Auto Breakpoint: Stepping to ${config.breakpoint?.maxVUs || 500} VUs`
            : `Peak: ${targetVUs} VUs | ${durationSec}s`}
        </span>
      </div>

      <div className="relative">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-24 overflow-visible">
          <defs>
            <linearGradient id="curveGradient" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#6366f1" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          <line
            x1={padding}
            y1={padding}
            x2={width - padding}
            y2={padding}
            stroke="#263045"
            strokeDasharray="3 3"
          />
          <line
            x1={padding}
            y1={height - padding}
            x2={width - padding}
            y2={height - padding}
            stroke="#263045"
          />

          {/* Fill Area */}
          <path d={areaD} fill="url(#curveGradient)" />

          {/* Stroke Line */}
          <path
            d={pathD}
            fill="none"
            stroke="#6366f1"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Key Markers */}
          {points.map(([x, y], i) => (
            <circle
              key={i}
              cx={x + padding}
              cy={y + padding}
              r="3.5"
              fill="#818cf8"
              stroke="#1e2333"
              strokeWidth="1.5"
            />
          ))}
        </svg>

        <div className="flex justify-between text-[10px] text-slate-500 font-mono mt-0.5 px-2">
          <span>0s</span>
          {type === 'ramp_up' && <span>Ramp: {rampUpSec}s</span>}
          {type === 'spike' && <span>Spike Peak</span>}
          <span>{durationSec}s</span>
        </div>
      </div>
    </div>
  );
};

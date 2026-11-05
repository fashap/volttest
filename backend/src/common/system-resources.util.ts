import * as os from 'os';
import { SystemResourceUsage } from './types';

export interface CpuTimesSnapshot {
  idle: number;
  total: number;
}

export function sampleCpuTimes(): CpuTimesSnapshot {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const core of cpus) {
    for (const t in core.times) {
      total += core.times[t as keyof typeof core.times];
    }
    idle += core.times.idle;
  }
  return { idle, total };
}

export function computeCpuPercent(s1: CpuTimesSnapshot, s2: CpuTimesSnapshot): number {
  const idleDiff = s2.idle - s1.idle;
  const totalDiff = s2.total - s1.total;
  if (totalDiff <= 0) return 0;
  const usage = (1 - idleDiff / totalDiff) * 100;
  return Math.min(100, Math.max(0, parseFloat(usage.toFixed(1))));
}

export function getMemorySnapshot(): {
  memoryPercent: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
} {
  const total = os.totalmem();
  const free = os.freemem();
  const used = Math.max(0, total - free);
  return {
    memoryTotalMb: Math.round(total / (1024 * 1024)),
    memoryUsedMb: Math.round(used / (1024 * 1024)),
    memoryPercent: parseFloat(((used / total) * 100).toFixed(1)),
  };
}

export async function captureSystemResourceUsage(
  sampleWindowMs = 150,
): Promise<SystemResourceUsage> {
  const s1 = sampleCpuTimes();
  await new Promise((resolve) => setTimeout(resolve, sampleWindowMs));
  const s2 = sampleCpuTimes();
  const cpuPercent = computeCpuPercent(s1, s2);
  const mem = getMemorySnapshot();
  return {
    cpuPercent,
    ...mem,
    timestamp: new Date().toISOString(),
  };
}


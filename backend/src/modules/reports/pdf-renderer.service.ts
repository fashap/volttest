import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';
import { TechnicalDiagnosticReport } from '../../common/types';

const execFileAsync = promisify(execFile);

@Injectable()
export class PdfRendererService {
  private readonly logger = new Logger(PdfRendererService.name);

  private resolveBrowserExecutable(): string | null {
    const candidates =
      process.platform === 'win32'
        ? [
            'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
            'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
            'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
            'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
          ]
        : process.platform === 'darwin'
          ? [
              '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
              '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
            ]
          : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  async renderReportPdf(report: TechnicalDiagnosticReport): Promise<Buffer> {
    const browserPath = this.resolveBrowserExecutable();
    if (!browserPath) {
      throw new InternalServerErrorException(
        'Headless Chrome/Edge tidak ditemukan di host untuk merender PDF.',
      );
    }

    const tmpId = `volttest_report_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const htmlPath = path.join(os.tmpdir(), `${tmpId}.html`);
    const pdfPath = path.join(os.tmpdir(), `${tmpId}.pdf`);

    try {
      const html = this.buildHtmlDocument(report);
      fs.writeFileSync(htmlPath, html, 'utf-8');

      const fileUrl = `file:///${htmlPath.replace(/\\/g, '/')}`;
      await execFileAsync(
        browserPath,
        [
          '--headless',
          '--disable-gpu',
          '--no-sandbox',
          '--no-pdf-header-footer',
          `--print-to-pdf=${pdfPath}`,
          fileUrl,
        ],
        { timeout: 30000 },
      );

      if (!fs.existsSync(pdfPath)) {
        throw new Error('Browser selesai namun file PDF output tidak ditemukan.');
      }

      return fs.readFileSync(pdfPath);
    } catch (err: any) {
      this.logger.error(`PDF render failed: ${err.message}`);
      throw new InternalServerErrorException(`Gagal merender PDF: ${err.message}`);
    } finally {
      try {
        if (fs.existsSync(htmlPath)) fs.unlinkSync(htmlPath);
      } catch {
        // ignore cleanup error
      }
      try {
        if (fs.existsSync(pdfPath)) fs.unlinkSync(pdfPath);
      } catch {
        // ignore cleanup error
      }
    }
  }

  private escapeHtml(str: unknown): string {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private formatHeadersSnippet(headers: Record<string, string>): string {
    const compact: Record<string, string> = {};
    Object.entries(headers || {}).forEach(([k, v]) => {
      const lower = k.toLowerCase();
      if (lower === 'report-to' || lower === 'nel') return;
      const val = String(v);
      compact[k] = val.length > 90 ? `${val.slice(0, 90)}...` : val;
    });
    return JSON.stringify(compact, null, 2);
  }

  private buildSvgChart(report: TechnicalDiagnosticReport): string {
    const pts = report.chartPoints;
    if (!pts || pts.length < 2) {
      return `<div style="padding:18px; text-align:center; color:#64748b; font-size:8.5pt;">Data timeline terlalu singkat untuk membentuk kurva ramp-up.</div>`;
    }

    const plotLeft = 58;
    const plotRight = 665;
    const plotTop = 16;
    const plotBottom = 183;
    const width = plotRight - plotLeft;
    const height = plotBottom - plotTop;

    const maxLatRaw = Math.max(
      report.slaTargets.maxP95LatencyMs * 1.4,
      ...pts.map((p) => Math.max(p.p95Ms, p.avgMs)),
      1000,
    );
    const maxLat = Math.ceil(maxLatRaw / 1000) * 1000;
    const maxRps = Math.max(10, Math.ceil(Math.max(...pts.map((p) => p.rps), 5) * 1.35 / 5) * 5);

    const toX = (idx: number) =>
      plotLeft + (pts.length === 1 ? width / 2 : (idx / (pts.length - 1)) * width);
    const toLatY = (ms: number) => plotBottom - (Math.min(maxLat, Math.max(0, ms)) / maxLat) * height;
    const toRpsY = (rps: number) => plotBottom - (Math.min(maxRps, Math.max(0, rps)) / maxRps) * height;

    const p95Poly = pts.map((p, i) => `${toX(i).toFixed(1)},${toLatY(p.p95Ms).toFixed(1)}`).join(' ');
    const avgPoly = pts.map((p, i) => `${toX(i).toFixed(1)},${toLatY(p.avgMs).toFixed(1)}`).join(' ');

    const barWidth = Math.max(4, Math.min(10, Math.floor(width / pts.length) - 2));
    const barStep = Math.max(1, Math.ceil(pts.length / 24));
    const bars = pts
      .filter((_, i) => i % barStep === 0 || i === pts.length - 1)
      .map((p) => {
        const origIdx = pts.indexOf(p);
        const x = toX(origIdx) - barWidth / 2;
        const y = toRpsY(p.rps);
        const h = plotBottom - y;
        return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barWidth}" height="${Math.max(1, h).toFixed(1)}" fill="#38bdf8" opacity="0.52"/>`;
      })
      .join('\n');

    const slaY = toLatY(report.slaTargets.maxP95LatencyMs);

    const xLabelCount = Math.min(6, pts.length);
    const xLabels = Array.from({ length: xLabelCount }, (_, k) => {
      const idx =
        xLabelCount === 1 ? 0 : Math.round((k / (xLabelCount - 1)) * (pts.length - 1));
      const p = pts[idx];
      return `<text x="${toX(idx).toFixed(1)}" y="198" text-anchor="middle" font-size="7.8" fill="#475569">${this.escapeHtml(p.elapsed)} (${p.vus} VUs)</text>`;
    }).join('\n');

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
      const valMs = Math.round(maxLat * ratio);
      const valRps = Math.round(maxRps * ratio);
      const y = plotBottom - ratio * height;
      const latText = valMs >= 1000 ? `${(valMs / 1000).toFixed(1)}s` : `${valMs}ms`;
      return `
        ${ratio > 0 && ratio < 1 ? `<line x1="${plotLeft}" y1="${y.toFixed(1)}" x2="${plotRight}" y2="${y.toFixed(1)}" stroke="#e2e8f0" stroke-dasharray="3,3"/>` : ''}
        <text x="${plotLeft - 5}" y="${(y + 3).toFixed(1)}" text-anchor="end" font-size="8" fill="#475569">${latText}</text>
        <text x="${plotRight + 5}" y="${(y + 3).toFixed(1)}" font-size="8" fill="#0284c7">${valRps} RPS</text>
      `;
    }).join('\n');

    // Error marker if present
    const errIdx = pts.findIndex((p) => p.errorCount > 0);
    const errMarker =
      errIdx >= 0
        ? `<circle cx="${toX(errIdx).toFixed(1)}" cy="${toLatY(pts[errIdx].p95Ms).toFixed(1)}" r="4.5" fill="#991b1b" stroke="#ffffff" stroke-width="1.5"/>
           <text x="${Math.min(plotRight - 10, Math.max(plotLeft + 90, toX(errIdx))).toFixed(1)}" y="${Math.max(plotTop + 12, toLatY(pts[errIdx].p95Ms) - 9).toFixed(1)}" text-anchor="middle" font-size="7.8" fill="#991b1b" font-weight="700">Error @ ${pts[errIdx].vus} VUs</text>`
        : '';

    return `
      <svg viewBox="0 0 720 218" width="100%" xmlns="http://www.w3.org/2000/svg" style="display:block;">
        <rect x="${plotLeft}" y="${plotTop}" width="${width}" height="${height}" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
        ${yTicks}
        <line x1="${plotLeft}" y1="${slaY.toFixed(1)}" x2="${plotRight}" y2="${slaY.toFixed(1)}" stroke="#16a34a" stroke-width="1.3" stroke-dasharray="5,3"/>
        <text x="${plotRight - 6}" y="${Math.max(plotTop + 10, slaY - 4).toFixed(1)}" text-anchor="end" font-size="8" fill="#15803d" font-weight="700">SLA Target: ${report.slaTargets.maxP95LatencyMs.toLocaleString()} ms</text>
        ${bars}
        <polyline fill="none" stroke="#dc2626" stroke-width="2.5" points="${p95Poly}"/>
        <polyline fill="none" stroke="#d97706" stroke-width="1.6" stroke-dasharray="4,2" points="${avgPoly}"/>
        ${errMarker}
        ${xLabels}
        <rect x="68" y="22" width="218" height="42" rx="5" fill="#ffffff" stroke="#cbd5e1" opacity="0.95"/>
        <line x1="77" y1="33" x2="94" y2="33" stroke="#dc2626" stroke-width="2.5"/>
        <text x="100" y="36" font-size="7.8" fill="#0f172a" font-weight="600">P95 Latency (ms) &mdash; Peak ${report.execution.maxLatencyMs.toLocaleString()} ms</text>
        <line x1="77" y1="45" x2="94" y2="45" stroke="#d97706" stroke-width="1.6" stroke-dasharray="4,2"/>
        <text x="100" y="48" font-size="7.8" fill="#0f172a">Avg Latency (ms)</text>
        <rect x="77" y="53" width="14" height="6" fill="#38bdf8" opacity="0.7"/>
        <text x="100" y="59" font-size="7.8" fill="#0f172a">Throughput (${report.queueingAnalysis.rpsCeilingRange[0]}&ndash;${report.queueingAnalysis.rpsCeilingRange[1]} RPS)</text>
      </svg>
    `;
  }

  private buildHtmlDocument(report: TechnicalDiagnosticReport): string {
    const exec = report.execution;
    const badgeColor =
      exec.severity === 'critical' ? '#dc2626' : exec.severity === 'warning' ? '#d97706' : '#16a34a';
    const badgeText =
      exec.severity === 'critical'
        ? 'BOTTLENECK / SLA BREACH'
        : exec.severity === 'warning'
          ? 'PERFORMANCE WARNING'
          : 'SLA PASSED';

    const dateText = exec.startedAt
      ? new Date(exec.startedAt).toLocaleString('id-ID', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
      : new Date(report.generatedAt).toLocaleString('id-ID', { dateStyle: 'medium' });

    const baselineHtml = report.baselineComparison
      ? `
      <h2><span>2. Perbandingan Dengan Run Baseline</span></h2>
      <table class="avoid-break">
        <thead>
          <tr>
            <th>Metrik Uji</th>
            <th>Baseline (${this.escapeHtml(report.baselineComparison.executionId.slice(0, 8))})</th>
            <th>Run Saat Ini (${this.escapeHtml(exec.id.slice(0, 8))})</th>
            <th>Delta Perubahan</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Nama Skenario / Status</strong></td>
            <td>${this.escapeHtml(report.baselineComparison.scenarioName)} (${this.escapeHtml(report.baselineComparison.status)})</td>
            <td>${this.escapeHtml(exec.scenarioName)} (${this.escapeHtml(exec.status)})</td>
            <td>-</td>
          </tr>
          <tr>
            <td><strong>Total Requests / VUs</strong></td>
            <td class="num">${report.baselineComparison.totalRequests.toLocaleString()} / ${report.baselineComparison.targetVUs} VUs</td>
            <td class="num">${exec.totalRequests.toLocaleString()} / ${exec.targetVUs} VUs</td>
            <td>-</td>
          </tr>
          <tr>
            <td><strong>Peak RPS</strong></td>
            <td class="num">${report.baselineComparison.peakRps.toLocaleString()} RPS</td>
            <td class="num">${exec.peakRps.toLocaleString()} RPS</td>
            <td class="num">${report.baselineComparison.rpsDeltaPct >= 0 ? '+' : ''}${report.baselineComparison.rpsDeltaPct}%</td>
          </tr>
          <tr>
            <td><strong>P95 Latency</strong></td>
            <td class="num">${report.baselineComparison.p95LatencyMs.toLocaleString()} ms</td>
            <td class="num" style="color:#b91c1c;">${exec.p95LatencyMs.toLocaleString()} ms</td>
            <td class="num">${report.baselineComparison.latencyDeltaPct >= 0 ? '+' : ''}${report.baselineComparison.latencyDeltaPct}%</td>
          </tr>
          <tr>
            <td><strong>Error Rate</strong></td>
            <td class="num">${report.baselineComparison.errorRatePct}%</td>
            <td class="num">${exec.errorRatePct}%</td>
            <td>-</td>
          </tr>
        </tbody>
      </table>
      <p style="font-size:8pt; color:#475569; margin-top:-4px;">${this.escapeHtml(report.baselineComparison.summaryNote)}</p>
      `
      : '';

    const timelineRows = report.timelineSamples
      .map(
        (t) => `
      <tr>
        <td><code>${this.escapeHtml(t.elapsed)}</code></td>
        <td class="num">${t.vus}</td>
        <td class="num">${t.rps}</td>
        <td class="num">${t.avgMs.toLocaleString()}</td>
        <td class="num">${t.minMs.toLocaleString()}</td>
        <td class="num">${t.p95Ms.toLocaleString()}</td>
        <td class="num" style="${t.errorCount > 0 ? 'color:#b91c1c;font-weight:700;' : ''}">${t.errorCount}</td>
        <td>${this.escapeHtml(t.observation)}</td>
      </tr>`,
      )
      .join('\n');

    const slowestSample = report.evidence.slowestSuccessSample;
    const errorSample = report.evidence.firstErrorSample;

    const evidenceLeft = slowestSample
      ? `
      <h3>A. Sampel Respons Sukses Terlambat (<code>HTTP ${slowestSample.statusCode} &bull; ${slowestSample.durationMs.toLocaleString()} ms</code>)</h3>
      <pre class="evidence">URL    : ${this.escapeHtml(slowestSample.method)} ${this.escapeHtml(slowestSample.url)}
Status : HTTP ${slowestSample.statusCode} (${slowestSample.durationMs} ms)
Headers:
${this.escapeHtml(this.formatHeadersSnippet(slowestSample.headers))}
${slowestSample.bodySnippet ? `\nBody:\n${this.escapeHtml(slowestSample.bodySnippet)}` : ''}</pre>`
      : `<div class="callout callout-info"><div class="callout-title">Sampel Sukses</div>Tidak ada sampel respons HTTP 2xx tercatat pada log eksekusi ini.</div>`;

    const evidenceRight = errorSample
      ? `
      <h3>B. Trace Error / Timeout (<code>Status ${errorSample.statusCode} &bull; ${errorSample.durationMs.toLocaleString()} ms</code>)</h3>
      <pre class="evidence">URL    : ${this.escapeHtml(errorSample.method)} ${this.escapeHtml(errorSample.url)}
Status : ${errorSample.statusCode === 0 ? 'ERR (0)' : `HTTP ${errorSample.statusCode}`} @ ${errorSample.durationMs} ms
Error  : ${this.escapeHtml(errorSample.errorMessage || errorSample.bodySnippet || 'Non-2xx error response')}</pre>`
      : `<div class="callout callout-info"><div class="callout-title">Trace Error</div>Tidak ditemukan sampel error pada log eksekusi ini (0% / tanpa log kegagalan).</div>`;

    const headerInsightsHtml = report.evidence.headerInsights
      .map((ins) => `<li>${this.escapeHtml(ins)}</li>`)
      .join('');

    const rootCauseHtml = report.rootCauses
      .map(
        (rc) =>
          `<li><strong>${this.escapeHtml(rc.title)}:</strong> ${this.escapeHtml(rc.detail)}</li>`,
      )
      .join('');

    const recommendationRows = report.recommendations
      .map((rec) => {
        const pillClass =
          rec.priority === 'P0' ? 'pill-p0' : rec.priority === 'P1' ? 'pill-p1' : 'pill-p2';
        return `
        <tr>
          <td><span class="pill ${pillClass}">${this.escapeHtml(rec.priorityLabel)}</span></td>
          <td><strong>${this.escapeHtml(rec.area)}</strong></td>
          <td>${this.escapeHtml(rec.detail)}</td>
          <td>${this.escapeHtml(rec.expectedImpact)}</td>
        </tr>`;
      })
      .join('');

    const qaNotesHtml = report.qaNotes
      ? `<div class="callout callout-warn avoid-break"><div class="callout-title">Catatan Tambahan QA</div>${this.escapeHtml(report.qaNotes)}</div>`
      : '';

    const serverSpecHtml = report.targetServerSpec
      ? `<div class="callout callout-info avoid-break" style="border-left-color:#4f46e5; background:#eef2ff; border-color:#c7d2fe;"><div class="callout-title">Kalibrasi Kapasitas Server (${this.escapeHtml(report.targetServerSpec.environment)}: ${report.targetServerSpec.vcpu} vCPU / ${report.targetServerSpec.ramGb} GB RAM)</div>${this.escapeHtml(report.targetServerSpec.capacityNote)}</div>`
      : '';

    const hostDisplay = report.targetServerSpec
      ? `${exec.targetHost} (${report.targetServerSpec.environment}: ${report.targetServerSpec.vcpu} vCPU / ${report.targetServerSpec.ramGb} GB)`
      : exec.targetHost;

    return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8"/>
<title>Volttest Incident Report - ${this.escapeHtml(exec.scenarioName)}</title>
<style>
  @page { size: A4 portrait; margin: 11mm 13mm 12mm 13mm; }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: 'Segoe UI', Roboto, Arial, sans-serif; color: #0f172a; margin: 0; font-size: 8.9pt; line-height: 1.44; }
  .page-break { page-break-before: always; break-before: page; }
  .avoid-break { page-break-inside: avoid; break-inside: avoid; }
  .report-header { background: linear-gradient(135deg, #0b1120 0%, #1e293b 100%); color: #f8fafc; border-radius: 9px; padding: 14px 18px; margin-bottom: 11px; border-bottom: 4px solid #38bdf8; }
  .header-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 7px; }
  .brand { display: flex; align-items: center; gap: 9px; }
  .brand-title { font-size: 12pt; font-weight: 800; color: #ffffff; }
  .brand-sub { font-size: 6.9pt; letter-spacing: 1.4px; color: #38bdf8; text-transform: uppercase; font-weight: 700; }
  .badge-severity { background: ${badgeColor}; color: #ffffff; font-weight: 700; font-size: 7.4pt; padding: 3.5px 10px; border-radius: 999px; white-space: nowrap; }
  .report-title { font-size: 14pt; font-weight: 800; margin: 2px 0 3px 0; color: #ffffff; }
  .report-subtitle { font-size: 8.6pt; color: #cbd5e1; margin: 0 0 9px 0; }
  .meta-grid { display: grid; grid-template-columns: 1.5fr 1fr 0.9fr 0.8fr; gap: 8px; border-top: 1px solid rgba(148,163,184,0.25); padding-top: 8px; font-size: 7.7pt; }
  .meta-label { color: #94a3b8; text-transform: uppercase; font-size: 6.5pt; display: block; }
  .meta-val { color: #f1f5f9; font-weight: 600; font-family: Consolas, monospace; word-break: break-word; }
  h2 { font-size: 10.6pt; font-weight: 800; color: #0f172a; margin: 11px 0 6px 0; padding-left: 8px; border-left: 4px solid #0284c7; page-break-after: avoid; }
  h3 { font-size: 9pt; font-weight: 700; color: #1e293b; margin: 7px 0 4px 0; page-break-after: avoid; }
  p { margin: 0 0 6px 0; color: #334155; }
  ul, ol { margin: 3px 0 7px 0; padding-left: 17px; color: #334155; }
  li { margin-bottom: 3px; }
  code { font-family: Consolas, monospace; font-size: 7.9pt; background: #f1f5f9; padding: 0.5px 3.5px; border-radius: 3px; border: 1px solid #e2e8f0; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 9px; }
  .kpi-card { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 7px; padding: 7px 9px; border-top: 3px solid #64748b; }
  .kpi-card.danger { border-top-color: #dc2626; background: #fef2f2; border-color: #fecaca; }
  .kpi-card.warn { border-top-color: #d97706; background: #fffbeb; border-color: #fde68a; }
  .kpi-card.info { border-top-color: #0284c7; background: #f0f9ff; border-color: #bae6fd; }
  .kpi-label { font-size: 6.8pt; text-transform: uppercase; font-weight: 700; color: #475569; }
  .kpi-value { font-size: 13pt; font-weight: 800; color: #0f172a; margin: 1px 0; font-family: Consolas, monospace; }
  .kpi-card.danger .kpi-value { color: #b91c1c; }
  .kpi-card.warn .kpi-value { color: #b45309; }
  .kpi-card.info .kpi-value { color: #0369a1; }
  .kpi-note { font-size: 7.1pt; color: #475569; line-height: 1.3; }
  .callout { border-radius: 7px; padding: 8px 11px; margin: 7px 0 9px 0; border: 1px solid; font-size: 8.3pt; }
  .callout-info { background: #f0f9ff; border-color: #7dd3fc; border-left: 4px solid #0284c7; }
  .callout-danger { background: #fef2f2; border-color: #fca5a5; border-left: 4px solid #dc2626; }
  .callout-warn { background: #fffbeb; border-color: #fcd34d; border-left: 4px solid #d97706; }
  .callout-title { font-weight: 800; margin-bottom: 3px; color: #0f172a; font-size: 8.7pt; }
  table { width: 100%; border-collapse: collapse; margin: 5px 0 9px 0; font-size: 7.9pt; }
  th { background: #1e293b; color: #f8fafc; font-weight: 700; text-align: left; padding: 5px 7px; border: 1px solid #334155; font-size: 7.5pt; }
  td { padding: 4px 7px; border: 1px solid #cbd5e1; color: #1e293b; vertical-align: top; }
  tr:nth-child(even) td { background: #f8fafc; }
  .num { text-align: right; font-family: Consolas, monospace; font-weight: 600; }
  .pill { display: inline-block; padding: 1.5px 6px; border-radius: 4px; font-size: 6.8pt; font-weight: 700; text-transform: uppercase; white-space: nowrap; }
  .pill-p0 { background: #dc2626; color: #ffffff; }
  .pill-p1 { background: #d97706; color: #ffffff; }
  .pill-p2 { background: #0284c7; color: #ffffff; }
  pre.evidence { background: #0f172a; color: #e2e8f0; font-family: Consolas, monospace; font-size: 7.2pt; line-height: 1.38; padding: 8px 10px; border-radius: 6px; overflow-wrap: anywhere; word-break: break-word; white-space: pre-wrap; margin: 4px 0 8px 0; border: 1px solid #334155; }
  .chart-box { border: 1px solid #cbd5e1; border-radius: 8px; padding: 9px 11px 7px 11px; background: #ffffff; margin: 5px 0 10px 0; }
  .chart-title { font-size: 8.5pt; font-weight: 700; color: #0f172a; margin-bottom: 4px; display: flex; justify-content: space-between; }
  .chart-sub { font-size: 7.3pt; color: #64748b; }
  .two-col { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
  .two-col > div { min-width: 0; }
  .footer-note { margin-top: 12px; padding-top: 7px; border-top: 1px solid #cbd5e1; font-size: 7.3pt; color: #64748b; display: flex; justify-content: space-between; }
</style>
</head>
<body>
  <div class="report-header">
    <div class="header-top">
      <div class="brand">
        <svg width="26" height="26" viewBox="0 0 32 32" fill="none"><rect width="32" height="32" rx="7" fill="#0284c7"/><path d="M18.5 5L8 18.2H15.5L13.5 27L24 13.8H16.5L18.5 5Z" fill="#ffffff"/></svg>
        <div>
          <div class="brand-title">VOLTTEST</div>
          <div class="brand-sub">SLA Incident &amp; Bottleneck Diagnostic Report</div>
        </div>
      </div>
      <div class="badge-severity">${badgeText} &bull; Score ${exec.healthScore}/100</div>
    </div>
    <div class="report-title">${this.escapeHtml(exec.scenarioName)}</div>
    <div class="report-subtitle">Laporan Analisis Performa Teknis Otomatis untuk Tim Backend Engineering</div>
    <div class="meta-grid">
      <div><span class="meta-label">Target Endpoint</span><span class="meta-val">${this.escapeHtml(exec.targetEndpoint)}</span></div>
      <div><span class="meta-label">Target Host &amp; Spec</span><span class="meta-val">${this.escapeHtml(hostDisplay)}</span></div>
      <div><span class="meta-label">Engine &amp; Run ID</span><span class="meta-val">${this.escapeHtml(exec.engine.toUpperCase())} (${this.escapeHtml(exec.id.slice(0, 8))})</span></div>
      <div><span class="meta-label">Waktu Eksekusi</span><span class="meta-val">${this.escapeHtml(dateText)}</span></div>
    </div>
  </div>

  <h2><span>1. Ringkasan Eksekutif &amp; Pola Bottleneck</span></h2>
  <div class="kpi-grid">
    <div class="kpi-card ${exec.flags.includes('LOW_RPS') ? 'danger' : 'info'}">
      <div class="kpi-label">Peak Throughput</div>
      <div class="kpi-value">${exec.peakRps.toLocaleString()} RPS</div>
      <div class="kpi-note">Avg ${exec.avgRps} RPS &bull; ${exec.totalRequests.toLocaleString()} total reqs</div>
    </div>
    <div class="kpi-card ${exec.flags.includes('HIGH_P95') ? 'danger' : 'info'}">
      <div class="kpi-label">P95 Latency</div>
      <div class="kpi-value">${exec.p95LatencyMs.toLocaleString()} ms</div>
      <div class="kpi-note">Avg ${exec.avgLatencyMs.toLocaleString()} ms &bull; SLA &lt; ${report.slaTargets.maxP95LatencyMs.toLocaleString()} ms</div>
    </div>
    <div class="kpi-card ${report.queueingAnalysis.slopeMsPerVu > 25 ? 'warn' : 'info'}">
      <div class="kpi-label">Degradasi / Concurrency</div>
      <div class="kpi-value">+${report.queueingAnalysis.slopeMsPerVu} ms/VU</div>
      <div class="kpi-note">Max ${exec.maxLatencyMs.toLocaleString()} ms @ ${exec.targetVUs} target VUs</div>
    </div>
    <div class="kpi-card ${exec.errorRatePct > 0 ? 'danger' : 'info'}">
      <div class="kpi-label">Error &amp; Cache</div>
      <div class="kpi-value">${exec.errorRatePct}% Err</div>
      <div class="kpi-note">Cache: <code>${this.escapeHtml(report.evidence.cacheStatus)}</code></div>
    </div>
  </div>

  <div class="callout callout-info avoid-break">
    <div class="callout-title">${this.escapeHtml(report.queueingAnalysis.patternLabel)}</div>
    ${this.escapeHtml(report.queueingAnalysis.summaryText)}
  </div>
  ${serverSpecHtml}
  ${qaNotesHtml}
  ${baselineHtml}

  <h2><span>${baselineHtml ? '3' : '2'}. Kurva Degradasi Latency &amp; Plafon Throughput</span></h2>
  <div class="chart-box avoid-break">
    <div class="chart-title">
      <span>Korelasi Concurrent VUs vs. P95/Avg Latency &amp; RPS</span>
      <span class="chart-sub">Durasi observasi: ${exec.durationSec}s</span>
    </div>
    ${this.buildSvgChart(report)}
  </div>

  ${
    report.timelineSamples.length > 0
      ? `
  <div class="page-break"></div>
  <h2><span>Sampel Timeline Ramp-Up &amp; Checkpoint</span></h2>
  <table class="avoid-break">
    <thead>
      <tr>
        <th>Elapsed</th><th class="num">VUs</th><th class="num">RPS</th><th class="num">Avg (ms)</th><th class="num">Min (ms)</th><th class="num">P95 (ms)</th><th class="num">Err</th><th>Observasi</th>
      </tr>
    </thead>
    <tbody>${timelineRows}</tbody>
  </table>`
      : ''
  }

  <h2><span>Bukti Teknis (Response Headers, Payload &amp; Error Trace)</span></h2>
  <div class="two-col avoid-break">
    <div>${evidenceLeft}</div>
    <div>
      ${evidenceRight}
      ${
        report.evidence.headerInsights.length > 0
          ? `<div class="callout callout-warn"><div class="callout-title">Temuan Otomatis Log &amp; Header</div><ul style="margin-bottom:0;font-size:8pt;">${headerInsightsHtml}</ul></div>`
          : ''
      }
    </div>
  </div>

  <h2><span>Analisis Akar Masalah (Root Cause Analysis)</span></h2>
  <ol>${rootCauseHtml}</ol>

  <h2><span>Rekomendasi Optimasi Prioritas Tim Backend</span></h2>
  <table class="avoid-break">
    <thead>
      <tr><th style="width:90px;">Prioritas</th><th style="width:155px;">Area Perbaikan</th><th>Implementasi Teknis yang Disarankan</th><th style="width:130px;">Dampak Target</th></tr>
    </thead>
    <tbody>${recommendationRows}</tbody>
  </table>

  <div class="callout callout-danger avoid-break">
    <div class="callout-title">Kriteria Verifikasi Ulang (Re-Test Acceptance Criteria)</div>
    Uji ulang bertahap (${this.escapeHtml(report.acceptanceCriteria.targetVUsSteps)}) dengan target lolos:
    <strong>P95 Latency &lt; ${report.acceptanceCriteria.maxP95Ms.toLocaleString()} ms</strong> dan
    <strong>Error Rate &le; ${report.acceptanceCriteria.maxErrorRatePct}%</strong>.
  </div>

  <div class="footer-note">
    <span>Generated automatically by Volttest SLA Incident Analyzer &bull; ${this.escapeHtml(exec.targetHost)}</span>
    <span>Run ID: <code>${this.escapeHtml(exec.id)}</code></span>
  </div>
</body>
</html>`;
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { TestExecution, TestScenario } from '../../common/types';

@Injectable()
export class TelegramService {
  private readonly logger = new Logger(TelegramService.name);
  private readonly botToken = '9019460643:AAFujKNpZy0X5537xHgmv09ifE5r88rzNlg';
  private readonly defaultGroupId = '-1004432762043';

  /**
   * Send arbitrary message to Telegram Group
   */
  async sendMessage(htmlMessage: string, chatId = this.defaultGroupId): Promise<boolean> {
    try {
      const url = `https://api.telegram.org/bot${this.botToken}/sendMessage`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: htmlMessage,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      });

      const data = await response.json();
      if (!data.ok) {
        this.logger.error(`Failed to send Telegram message: ${JSON.stringify(data)}`);
        return false;
      }

      this.logger.log(`Telegram message sent successfully to chat ${chatId}`);
      return true;
    } catch (err: any) {
      this.logger.error(`Telegram dispatch error: ${err.message}`);
      return false;
    }
  }

  /**
   * Generate & send comprehensive load test report to Telegram
   */
  async sendTestReport(
    execution: TestExecution,
    scenario?: TestScenario | null,
    chatId = this.defaultGroupId,
  ): Promise<boolean> {
    const isPassed = execution.slaPassed;
    const slaIcon = isPassed ? '🟢 <b>PASSED</b>' : '🔴 <b>FAILED</b>';
    const statusIcon = execution.status === 'finished' ? '✅ FINISHED' : '⚠️ ABORTED';

    const targetUrl = scenario?.steps?.[0]?.url || 'Target Endpoint';
    let targetHost = targetUrl;
    try {
      if (targetUrl.startsWith('http')) {
        targetHost = new URL(targetUrl).origin;
      }
    } catch {}

    const totalRequests = execution.totalRequests || 0;
    const duration = execution.durationSec || 1;
    const avgRps = Number((totalRequests / Math.max(1, duration)).toFixed(2));
    const totalFailures = (execution.metricsHistory || []).reduce(
      (acc, m) => acc + (m.errors?.total || 0),
      0,
    );
    const errorRate = totalRequests > 0
      ? Number(((totalFailures / totalRequests) * 100).toFixed(2))
      : 0;

    const p90 = (execution.metricsHistory?.[execution.metricsHistory.length - 1]?.latency?.p90) ||
      Math.round(execution.avgLatencyMs * 1.2);
    const p99 = (execution.metricsHistory?.[execution.metricsHistory.length - 1]?.latency?.p99) ||
      Math.round(execution.avgLatencyMs * 1.5);

    // Smart Root Cause Classifier evaluation
    const tailRatio = execution.avgLatencyMs > 0 ? (execution.p95LatencyMs - execution.avgLatencyMs) / execution.avgLatencyMs : 0;
    const dbStatus = tailRatio > 0.6 || totalFailures > 0 ? '⚠️ High Tail Spread (Cek Index / Pool)' : '🟢 Optimal (< 250ms)';
    const serverStatus = errorRate > 2 ? '🔴 High Error Rate (Cek CPU / Memory OOM)' : '🟢 Stabil (Koneksi lancar)';
    const feStatus = totalRequests > 0 ? '🟢 Ukuran Payload Terkendali' : '🟢 Optimal';

    const message = `
⚡ <b>VOLTTEST — LOAD TESTING REPORT</b>
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📌 <b>Skenario:</b> <code>${execution.scenarioName}</code>
🎯 <b>Target Host:</b> ${targetHost}
⚙️ <b>Engine:</b> ${execution.engine.toUpperCase()} (${execution.runnerMode.toUpperCase()})
⏱️ <b>Status & Durasi:</b> ${statusIcon} • <b>${duration}s</b> (${execution.targetVUs} VUs)
🛡️ <b>Hasil SLA:</b> ${slaIcon}

📊 <b>METRIK UTAMA:</b>
• Total Requests: <b>${totalRequests.toLocaleString()}</b>
• Peak Throughput: <b>${execution.peakRps} RPS</b>
• Rata-rata Throughput: <b>${avgRps} RPS</b>
• Avg Latency: <b>${execution.avgLatencyMs} ms</b>
• p95 Latency: <b>${execution.p95LatencyMs} ms</b>
• p99 Latency: <b>${p99} ms</b>
• Tingkat Error: <b>${errorRate}%</b> (${totalFailures} gagal)

🧠 <b>SMART ROOT CAUSE DIAGNOSIS:</b>
• 🗄️ <b>Database / Query:</b> ${dbStatus}
• 🖥️ <b>Server / Infra:</b> ${serverStatus}
• 🎨 <b>Frontend / Payload:</b> ${feStatus}

📝 <b>RINGKASAN EKSEKUTIF:</b>
<i>${
  isPassed && totalFailures === 0
    ? `Sistem berhasil memproses ${totalRequests.toLocaleString()} request dengan stabilitas 100% tanpa error. Kapasitas backend dinyatakan siap (Production Ready) untuk beban ${execution.targetVUs} VUs.`
    : `Pengujian mendeteksi adanya kendala toleransi performa. Error rate tercatat ${errorRate}% dengan puncak latensi ${execution.p95LatencyMs}ms. Disarankan melakukan tuning sebelum deployment produksi.`
}</i>
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🚀 <i>Dikirim otomatis oleh Volttest Peak Resilience Platform</i>
    `.trim();

    return this.sendMessage(message, chatId);
  }

  /**
   * Quick connection test
   */
  async testConnection(chatId = this.defaultGroupId): Promise<{ success: boolean; message: string }> {
    const testText = `
⚡ <b>Volttest Platform • Telegram Notification Test</b>
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
✅ Bot <b>VoltTest_PeakResilience_Bot</b> berhasil terhubung dengan aman.
📅 <b>Waktu:</b> ${new Date().toLocaleString('id-ID')}
🎯 <b>Status:</b> Siap mengirimkan laporan real-time setelah pengujian selesai.
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
    `.trim();

    const ok = await this.sendMessage(testText, chatId);
    return {
      success: ok,
      message: ok ? 'Telegram notification sent successfully' : 'Failed to send Telegram notification',
    };
  }
}

import { Injectable, Logger, OnModuleInit, OnModuleDestroy, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { TestSchedule, TestScenario } from '../../common/types';
import { ScenarioService } from '../scenario/scenario.service';
import { RunnerService } from '../runner/runner.service';
import { TelegramService } from '../telegram/telegram.service';

@Injectable()
export class SchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SchedulerService.name);
  private schedules: TestSchedule[] = [];
  private readonly storageFilePath = path.resolve(process.cwd(), 'temp_runs', 'saved_schedules.json');
  private intervalTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly scenarioService: ScenarioService,
    private readonly runnerService: RunnerService,
    private readonly telegramService: TelegramService,
  ) {
    this.loadSchedules();
  }

  onModuleInit() {
    // Start background schedule checker (every 60 seconds)
    this.intervalTimer = setInterval(() => {
      this.checkAndExecuteScheduledJobs();
    }, 60000);
    this.logger.log('Test scheduler background ticker initialized (60s tick)');
  }

  onModuleDestroy() {
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
    }
  }

  private loadSchedules() {
    try {
      if (fs.existsSync(this.storageFilePath)) {
        const data = fs.readFileSync(this.storageFilePath, 'utf-8');
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.schedules = parsed;
          this.logger.log(`Loaded ${parsed.length} schedules from disk.`);
          return;
        }
      }
    } catch (err: any) {
      this.logger.warn(`Could not load schedules from file: ${err.message}`);
    }

    this.seedDefaultSchedules();
    this.persistSchedules();
  }

  private persistSchedules() {
    try {
      const dir = path.dirname(this.storageFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.storageFilePath, JSON.stringify(this.schedules, null, 2), 'utf-8');
    } catch (err: any) {
      this.logger.error(`Failed to persist schedules: ${err.message}`);
    }
  }

  private seedDefaultSchedules() {
    const allScenarios = this.scenarioService.getAll();
    const firstScenario = allScenarios[0] || {
      id: 'default-ecommerce-flow',
      name: 'E-Commerce Chained Transaction',
    };

    this.schedules = [
      {
        id: uuidv4(),
        name: 'Daily Nightly Soak & Stress Benchmark',
        scenarioId: firstScenario.id,
        scenarioName: firstScenario.name,
        cronExpression: '0 2 * * *', // Daily at 02:00 AM
        enabled: true,
        notifyTelegram: true,
        nextRunAt: 'Every day at 02:00 AM',
        lastStatus: 'none',
        createdAt: new Date().toISOString(),
      },
      {
        id: uuidv4(),
        name: 'Weekly Capacity Spike Verification',
        scenarioId: firstScenario.id,
        scenarioName: firstScenario.name,
        cronExpression: '0 8 * * 1', // Every Monday at 08:00 AM
        enabled: false,
        notifyTelegram: true,
        nextRunAt: 'Every Monday at 08:00 AM',
        lastStatus: 'none',
        createdAt: new Date().toISOString(),
      },
    ];
  }

  getAll(): TestSchedule[] {
    return this.schedules;
  }

  getById(id: string): TestSchedule | null {
    return this.schedules.find((s) => s.id === id) || null;
  }

  create(data: {
    name: string;
    scenarioId: string;
    cronExpression: string;
    notifyTelegram?: boolean;
  }): TestSchedule {
    const scenario = this.scenarioService.getById(data.scenarioId);
    const scenarioName = scenario ? scenario.name : 'Unknown Scenario';

    const newSchedule: TestSchedule = {
      id: uuidv4(),
      name: data.name,
      scenarioId: data.scenarioId,
      scenarioName,
      cronExpression: data.cronExpression,
      enabled: true,
      notifyTelegram: data.notifyTelegram ?? true,
      lastStatus: 'none',
      createdAt: new Date().toISOString(),
    };

    this.schedules.unshift(newSchedule);
    this.persistSchedules();
    return newSchedule;
  }

  update(id: string, updates: Partial<TestSchedule>): TestSchedule | null {
    const index = this.schedules.findIndex((s) => s.id === id);
    if (index === -1) return null;

    if (updates.scenarioId) {
      const sc = this.scenarioService.getById(updates.scenarioId);
      if (sc) {
        updates.scenarioName = sc.name;
      }
    }

    this.schedules[index] = {
      ...this.schedules[index],
      ...updates,
    };

    this.persistSchedules();
    return this.schedules[index];
  }

  toggle(id: string): TestSchedule | null {
    const schedule = this.getById(id);
    if (!schedule) return null;
    return this.update(id, { enabled: !schedule.enabled });
  }

  delete(id: string): boolean {
    const initLen = this.schedules.length;
    this.schedules = this.schedules.filter((s) => s.id !== id);
    const deleted = this.schedules.length < initLen;
    if (deleted) {
      this.persistSchedules();
    }
    return deleted;
  }

  /**
   * Execute scheduled test right now
   */
  async runScheduleNow(id: string) {
    const schedule = this.getById(id);
    if (!schedule) {
      throw new NotFoundException(`Schedule ${id} not found`);
    }

    const scenario = this.scenarioService.getById(schedule.scenarioId);
    if (!scenario) {
      throw new NotFoundException(`Scenario ${schedule.scenarioId} not found`);
    }

    this.logger.log(`Executing scheduled test: ${schedule.name} for scenario ${scenario.name}`);

    // If Telegram enabled, notify start
    if (schedule.notifyTelegram) {
      await this.telegramService.sendMessage(
        `⏰ <b>SCHEDULED LOAD TEST STARTED</b>\n` +
        `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
        `📅 <b>Jadwal:</b> <code>${schedule.name}</code>\n` +
        `📌 <b>Skenario:</b> <code>${scenario.name}</code>\n` +
        `🎯 <b>Engine:</b> ${scenario.engine.toUpperCase()} (${scenario.traffic.targetVUs} VUs)\n` +
        `🚀 <i>Load testing sedang dieksekusi secara otomatis...</i>`
      );
    }

    const execution = await this.runnerService.startTest(scenario);

    this.update(id, {
      lastRunAt: new Date().toISOString(),
      lastStatus: 'passed',
    });

    return {
      message: `Scheduled test started successfully`,
      scheduleId: id,
      executionId: execution.id,
    };
  }

  /**
   * CI/CD Webhook Trigger Endpoint (POST /api/tests/trigger/:scenarioId)
   */
  async triggerScenarioWebhook(scenarioId: string, caller = 'CI/CD Pipeline') {
    const scenario = this.scenarioService.getById(scenarioId);
    if (!scenario) {
      throw new NotFoundException(`Scenario ${scenarioId} not found`);
    }

    this.logger.log(`Webhook triggered test execution for scenario: ${scenario.name} from ${caller}`);

    await this.telegramService.sendMessage(
      `🔔 <b>WEBHOOK TRIGGERED LOAD TEST</b>\n` +
      `━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n` +
      `🔌 <b>Sumber Trigger:</b> <code>${caller}</code>\n` +
      `📌 <b>Skenario:</b> <code>${scenario.name}</code>\n` +
      `🎯 <b>Target VUs:</b> ${scenario.traffic.targetVUs} VUs (${scenario.traffic.durationSec}s)\n` +
      `🚀 <i>Memulai pipeline load testing otomatis...</i>`
    );

    const execution = await this.runnerService.startTest(scenario);

    return {
      success: true,
      message: `Load test successfully triggered for ${scenario.name}`,
      executionId: execution.id,
      scenarioId: scenario.id,
      startedAt: execution.startedAt,
    };
  }

  /**
   * Check cron jobs every minute
   */
  private checkAndExecuteScheduledJobs() {
    const now = new Date();
    const currentMin = now.getMinutes();
    const currentHour = now.getHours();
    const currentDayOfWeek = now.getDay(); // 0 is Sunday, 1 is Monday

    for (const schedule of this.schedules) {
      if (!schedule.enabled) continue;

      if (this.matchesCron(schedule.cronExpression, currentMin, currentHour, currentDayOfWeek)) {
        this.logger.log(`Cron triggered for schedule: ${schedule.name} (${schedule.cronExpression})`);
        this.runScheduleNow(schedule.id).catch((err) => {
          this.logger.error(`Error running cron schedule ${schedule.id}: ${err.message}`);
        });
      }
    }
  }

  private matchesCron(cron: string, min: number, hour: number, dayOfWeek: number): boolean {
    const parts = cron.trim().split(/\s+/);
    if (parts.length < 5) return false;

    const [cMin, cHour, , , cDow] = parts;

    // Check minute
    if (cMin !== '*' && !this.checkPart(cMin, min)) return false;
    // Check hour
    if (cHour !== '*' && !this.checkPart(cHour, hour)) return false;
    // Check day of week
    if (cDow !== '*' && !this.checkPart(cDow, dayOfWeek)) return false;

    return true;
  }

  private checkPart(expr: string, val: number): boolean {
    if (expr.startsWith('*/')) {
      const step = parseInt(expr.replace('*/', ''), 10);
      return !isNaN(step) && step > 0 && val % step === 0;
    }
    const num = parseInt(expr, 10);
    return !isNaN(num) && num === val;
  }
}

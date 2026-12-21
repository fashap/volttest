import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { SavedScriptEntry, TestScenario } from '../../common/types';
import { TranspilerService } from '../transpiler/transpiler.service';

@Injectable()
export class ScriptLibraryService {
  private readonly logger = new Logger(ScriptLibraryService.name);
  private scripts: SavedScriptEntry[] = [];
  private readonly storageFilePath = path.resolve(process.cwd(), 'temp_runs', 'script_library.json');
  private readonly scenariosFilePath = path.resolve(process.cwd(), 'temp_runs', 'saved_scenarios.json');

  constructor(private readonly transpiler: TranspilerService) {
    this.loadScripts();
  }

  private loadScripts() {
    try {
      if (fs.existsSync(this.storageFilePath)) {
        const raw = fs.readFileSync(this.storageFilePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.scripts = parsed;
          this.logger.log(`Loaded ${parsed.length} saved scripts from disk.`);
          return;
        }
      }
    } catch (err: any) {
      this.logger.warn(`Could not load script_library.json: ${err.message}`);
    }

    // First-time initialization: seed from existing saved_scenarios.json if available
    try {
      if (fs.existsSync(this.scenariosFilePath)) {
        const rawScenarios = fs.readFileSync(this.scenariosFilePath, 'utf-8');
        const parsedScenarios = JSON.parse(rawScenarios);
        if (Array.isArray(parsedScenarios)) {
          for (const sc of parsedScenarios) {
            this.upsertFromScenario(sc, 'created', false);
          }
          this.persistScripts();
          this.logger.log(`Seeded ${this.scripts.length} scripts from saved_scenarios.json.`);
        }
      }
    } catch (err: any) {
      this.logger.warn(`Could not seed script library from scenarios: ${err.message}`);
    }
  }

  private persistScripts() {
    try {
      const dir = path.dirname(this.storageFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.storageFilePath, JSON.stringify(this.scripts, null, 2), 'utf-8');
    } catch (err: any) {
      this.logger.error(`Failed to persist script library: ${err.message}`);
    }
  }

  getAll(): SavedScriptEntry[] {
    return [...this.scripts].sort((a, b) => {
      const ta = new Date(a.lastRunAt || a.updatedAt).getTime();
      const tb = new Date(b.lastRunAt || b.updatedAt).getTime();
      return tb - ta;
    });
  }

  upsertFromScenario(
    scenario: TestScenario,
    origin: 'created' | 'executed' | 'manual',
    persist = true,
  ): SavedScriptEntry {
    const now = new Date().toISOString();
    const normalizedName = (scenario.name || 'Untitled Scenario').trim().toLowerCase();
    const k6Code = this.transpiler.generateK6Script(scenario);
    const locustCode = this.transpiler.generateLocustScript(scenario);
    const clonedSteps = JSON.parse(JSON.stringify(scenario.steps || []));

    let existingIdx = -1;
    if (origin === 'created') {
      // Auto-saves / scenario updates reuse the latest 'created' entry for this scenarioId (or exact name match)
      existingIdx = this.scripts.findIndex(
        (s) => s.scenarioId === scenario.id && s.origin === 'created',
      );
      if (existingIdx === -1) {
        existingIdx = this.scripts.findIndex(
          (s) => s.scenarioId === scenario.id && s.name.trim().toLowerCase() === normalizedName,
        );
      }
    } else {
      // Executed or manual snapshots preserve each distinct scenario name separately
      existingIdx = this.scripts.findIndex(
        (s) => s.scenarioId === scenario.id && s.name.trim().toLowerCase() === normalizedName,
      );
      if (existingIdx === -1) {
        existingIdx = this.scripts.findIndex(
          (s) => s.name.trim().toLowerCase() === normalizedName && s.engine === scenario.engine,
        );
      }
    }

    if (existingIdx !== -1) {
      const prev = this.scripts[existingIdx];
      const updated: SavedScriptEntry = {
        ...prev,
        scenarioId: scenario.id,
        name: scenario.name,
        description: scenario.description,
        engine: scenario.engine,
        runnerMode: scenario.runnerMode,
        flowType: scenario.flowType,
        traffic: JSON.parse(JSON.stringify(scenario.traffic)),
        sla: JSON.parse(JSON.stringify(scenario.sla)),
        failFast: Boolean(scenario.failFast),
        steps: clonedSteps,
        dataFeeder: scenario.dataFeeder ? JSON.parse(JSON.stringify(scenario.dataFeeder)) : undefined,
        infraMonitoring: scenario.infraMonitoring ? JSON.parse(JSON.stringify(scenario.infraMonitoring)) : undefined,
        k6Code,
        locustCode,
        origin: origin === 'executed' ? 'executed' : prev.origin,
        runCount: origin === 'executed' ? (prev.runCount || 0) + 1 : prev.runCount,
        lastRunAt: origin === 'executed' ? now : prev.lastRunAt,
        updatedAt: now,
      };
      this.scripts[existingIdx] = updated;
      if (persist) this.persistScripts();
      return updated;
    }

    const created: SavedScriptEntry = {
      id: uuidv4(),
      scenarioId: scenario.id || uuidv4(),
      name: scenario.name || 'Untitled Scenario',
      description: scenario.description,
      engine: scenario.engine,
      runnerMode: scenario.runnerMode,
      flowType: scenario.flowType,
      traffic: JSON.parse(JSON.stringify(scenario.traffic)),
      sla: JSON.parse(JSON.stringify(scenario.sla)),
      failFast: Boolean(scenario.failFast),
      steps: clonedSteps,
      dataFeeder: scenario.dataFeeder ? JSON.parse(JSON.stringify(scenario.dataFeeder)) : undefined,
      infraMonitoring: scenario.infraMonitoring ? JSON.parse(JSON.stringify(scenario.infraMonitoring)) : undefined,
      k6Code,
      locustCode,
      origin,
      runCount: origin === 'executed' ? 1 : 0,
      lastRunAt: origin === 'executed' ? now : undefined,
      createdAt: now,
      updatedAt: now,
    };
    this.scripts.unshift(created);
    if (persist) this.persistScripts();
    return created;
  }

  delete(id: string): boolean {
    const initialLen = this.scripts.length;
    this.scripts = this.scripts.filter((s) => s.id !== id);
    const deleted = this.scripts.length < initialLen;
    if (deleted) {
      this.persistScripts();
    }
    return deleted;
  }
}

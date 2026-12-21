import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { TestScenario } from '../../common/types';
import { ScriptLibraryService } from '../scripts/script-library.service';

@Injectable()
export class ScenarioService {
  private readonly logger = new Logger(ScenarioService.name);
  private scenarios: TestScenario[] = [];
  private readonly storageFilePath = path.resolve(process.cwd(), 'temp_runs', 'saved_scenarios.json');

  constructor(private readonly scriptLibrary: ScriptLibraryService) {
    this.loadScenarios();
  }

  private loadScenarios() {
    try {
      if (fs.existsSync(this.storageFilePath)) {
        const data = fs.readFileSync(this.storageFilePath, 'utf-8');
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.scenarios = parsed;
          this.logger.log(`Loaded ${parsed.length} scenarios from disk.`);
          return;
        }
      }
    } catch (err: any) {
      this.logger.warn(`Could not load scenarios from file, seeding defaults: ${err.message}`);
    }

    this.seedDefaultScenarios();
    this.persistScenarios();
  }

  private persistScenarios() {
    try {
      const dir = path.dirname(this.storageFilePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.storageFilePath, JSON.stringify(this.scenarios, null, 2), 'utf-8');
    } catch (err: any) {
      this.logger.error(`Failed to persist scenarios: ${err.message}`);
    }
  }

  private seedDefaultScenarios() {
    const defaultChainedScenario: TestScenario = {
      id: 'default-ecommerce-flow',
      name: 'E-Commerce Chained Transaction (Auth -> Cart -> Checkout)',
      description: 'End-to-end user checkout journey extracting JWT token and injecting into order step.',
      engine: 'k6',
      runnerMode: 'native',
      flowType: 'chained',
      traffic: {
        type: 'ramp_up',
        targetVUs: 50,
        durationSec: 45,
        rampUpSec: 15,
      },
      sla: {
        maxAvgLatencyMs: 600,
        maxP90LatencyMs: 800,
        maxP95LatencyMs: 1000,
        maxErrorRatePct: 2.0,
        circuitBreaker5xxPct: 40.0,
      },
      failFast: true,
      steps: [
        {
          id: 'step-1',
          name: '1. User Authentication',
          method: 'POST',
          url: 'https://httpbin.org/post',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            username: 'performance_tester',
            password: 'secret_password_123',
          }, null, 2),
          pacingSec: 1,
          extractors: [
            {
              id: 'ext-1',
              source: 'body_json',
              expression: 'json.username',
              variableName: 'auth_user',
            },
          ],
        },
        {
          id: 'step-2',
          name: '2. Get Product Catalog & Inventory',
          method: 'GET',
          url: 'https://httpbin.org/get?user={{auth_user}}&category=electronics',
          headers: {
            'Accept': 'application/json',
            'Authorization': 'Bearer sample-token-{{auth_user}}',
          },
          pacingSec: 2,
          extractors: [
            {
              id: 'ext-2',
              source: 'header',
              expression: 'Date',
              variableName: 'server_time',
            },
          ],
        },
        {
          id: 'step-3',
          name: '3. Execute Order Checkout',
          method: 'POST',
          url: 'https://httpbin.org/post',
          headers: {
            'Content-Type': 'application/json',
            'X-Request-Time': '{{server_time}}',
            'Authorization': 'Bearer sample-token-{{auth_user}}',
          },
          body: JSON.stringify({
            itemId: 'SKU-9942',
            quantity: 2,
            customer: '{{auth_user}}',
          }, null, 2),
          pacingSec: 1,
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const singleEndpointScenario: TestScenario = {
      id: 'single-api-stress',
      name: 'High Concurrency API Benchmark (Search Endpoint)',
      description: 'Spike load testing on query search endpoint.',
      engine: 'k6',
      runnerMode: 'native',
      flowType: 'single',
      traffic: {
        type: 'spike',
        targetVUs: 100,
        durationSec: 30,
        rampUpSec: 5,
      },
      sla: {
        maxAvgLatencyMs: 400,
        maxP90LatencyMs: 650,
        maxP95LatencyMs: 900,
        maxErrorRatePct: 1.0,
        circuitBreaker5xxPct: 50.0,
      },
      failFast: false,
      steps: [
        {
          id: 'step-single',
          name: 'Search Products Endpoint',
          method: 'GET',
          url: 'https://httpbin.org/get?q=laptop&limit=20',
          headers: {
            'Accept': 'application/json',
          },
          pacingSec: 1,
        },
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.scenarios.push(defaultChainedScenario, singleEndpointScenario);
  }

  getAll(): TestScenario[] {
    return this.scenarios;
  }

  getById(id: string): TestScenario | null {
    return this.scenarios.find((s) => s.id === id) || null;
  }

  create(scenario: Omit<TestScenario, 'id' | 'createdAt' | 'updatedAt'>): TestScenario {
    const newScenario: TestScenario = {
      ...scenario,
      id: uuidv4(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.scenarios.unshift(newScenario);
    this.persistScenarios();
    this.scriptLibrary.upsertFromScenario(newScenario, 'created');
    return newScenario;
  }

  update(id: string, updates: Partial<TestScenario>): TestScenario | null {
    const index = this.scenarios.findIndex((s) => s.id === id);
    if (index === -1) {
      // Upsert if client had a local draft scenario not yet persisted on disk
      if (updates.name && Array.isArray(updates.steps)) {
        const upserted: TestScenario = {
          ...(updates as TestScenario),
          id,
          createdAt: updates.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        this.scenarios.unshift(upserted);
        this.persistScenarios();
        this.scriptLibrary.upsertFromScenario(upserted, 'created');
        return upserted;
      }
      return null;
    }

    this.scenarios[index] = {
      ...this.scenarios[index],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    this.persistScenarios();
    this.scriptLibrary.upsertFromScenario(this.scenarios[index], 'created');
    return this.scenarios[index];
  }

  delete(id: string): boolean {
    const initialLen = this.scenarios.length;
    this.scenarios = this.scenarios.filter((s) => s.id !== id);
    const deleted = this.scenarios.length < initialLen;
    if (deleted) {
      this.persistScenarios();
    }
    return deleted;
  }
}

import { Injectable, Logger } from '@nestjs/common';

export interface MockEndpoint {
  id: string;
  name: string;
  method: string;
  path: string;
  statusCode: number;
  delayMs: number;
  responseBody: string;
}

export interface ChaosConfig {
  enabled: boolean;
  latencyJitterMs: number;
  packetDropRatePct: number;
  mockEndpoints: MockEndpoint[];
}

@Injectable()
export class ChaosService {
  private readonly logger = new Logger(ChaosService.name);

  private config: ChaosConfig = {
    enabled: false,
    latencyJitterMs: 0,
    packetDropRatePct: 0,
    mockEndpoints: [
      {
        id: 'mock-1',
        name: 'Mock Payment Gateway',
        method: 'POST',
        path: '/payment',
        statusCode: 200,
        delayMs: 120,
        responseBody: JSON.stringify(
          {
            status: 'SUCCESS',
            transactionId: 'trx-mock-998877',
            paymentMethod: 'VIRTUAL_ACCOUNT',
            paidAt: new Date().toISOString(),
          },
          null,
          2,
        ),
      },
      {
        id: 'mock-2',
        name: 'Mock SMS OTP Gateway',
        method: 'POST',
        path: '/otp',
        statusCode: 200,
        delayMs: 80,
        responseBody: JSON.stringify(
          {
            status: 'SENT',
            provider: 'MockTelco',
            validMinutes: 5,
          },
          null,
          2,
        ),
      },
    ],
  };

  getConfig(): ChaosConfig {
    return this.config;
  }

  updateConfig(partial: Partial<ChaosConfig>): ChaosConfig {
    this.config = {
      ...this.config,
      ...partial,
    };
    this.logger.log(
      `Chaos config updated. Enabled: ${this.config.enabled}, Jitter: ${this.config.latencyJitterMs}ms, Drop: ${this.config.packetDropRatePct}%`,
    );
    return this.config;
  }

  addMockEndpoint(endpoint: Omit<MockEndpoint, 'id'>): MockEndpoint {
    const newEp: MockEndpoint = {
      ...endpoint,
      id: `mock-${Date.now()}`,
    };
    this.config.mockEndpoints.push(newEp);
    return newEp;
  }

  deleteMockEndpoint(id: string): boolean {
    const prev = this.config.mockEndpoints.length;
    this.config.mockEndpoints = this.config.mockEndpoints.filter((e) => e.id !== id);
    return this.config.mockEndpoints.length < prev;
  }

  async handleMock(
    subPath: string,
    method: string,
  ): Promise<{ statusCode: number; delayMs: number; body: string }> {
    const cleanPath = '/' + (subPath || '').replace(/^\/+/, '');
    const m = (method || 'GET').toUpperCase();

    const matched = this.config.mockEndpoints.find(
      (e) =>
        e.method.toUpperCase() === m &&
        (e.path === cleanPath || e.path === subPath || cleanPath.startsWith(e.path)),
    );

    let delay = matched ? matched.delayMs : 50;
    let statusCode = matched ? matched.statusCode : 200;
    let body = matched
      ? matched.responseBody
      : JSON.stringify({ message: 'Default Mock Response', path: cleanPath });

    // Apply chaos injection if active
    if (this.config.enabled) {
      if (this.config.latencyJitterMs > 0) {
        delay += Math.floor(Math.random() * this.config.latencyJitterMs);
      }
      if (
        this.config.packetDropRatePct > 0 &&
        Math.random() * 100 < this.config.packetDropRatePct
      ) {
        statusCode = Math.random() > 0.5 ? 503 : 504;
        body = JSON.stringify({
          error: 'Chaos Engineering Injected Failure',
          statusCode,
          timestamp: new Date().toISOString(),
        });
      }
    }

    if (delay > 0) {
      await new Promise((r) => setTimeout(r, delay));
    }

    return { statusCode, delayMs: delay, body };
  }
}


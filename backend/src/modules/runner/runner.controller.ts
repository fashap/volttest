import { Controller, Post, Get, Body, Param, NotFoundException } from '@nestjs/common';
import { RunnerService } from './runner.service';
import { TestScenario, TestExecution } from '../../common/types';

@Controller('api/tests')
export class RunnerController {
  constructor(private readonly runnerService: RunnerService) {}

  @Post('start')
  async startTest(@Body() scenario: TestScenario): Promise<TestExecution> {
    return this.runnerService.startTest(scenario);
  }

  @Post(':id/abort')
  async abortTest(
    @Param('id') id: string,
    @Body('reason') reason?: string,
  ): Promise<{ success: boolean }> {
    const success = await this.runnerService.abortTest(id, reason);
    return { success };
  }

  @Get('active')
  getActive(): { execution: TestExecution | null } {
    return { execution: this.runnerService.getActiveExecution() };
  }

  @Get('history')
  getHistory(): TestExecution[] {
    return this.runnerService.getExecutionHistory();
  }

  @Get('history/:id')
  getHistoryById(@Param('id') id: string): TestExecution {
    const execution = this.runnerService.getExecutionById(id);
    if (!execution) {
      throw new NotFoundException(`Execution with ID ${id} not found`);
    }
    return execution;
  }

  @Post('replay')
  async replayRequest(
    @Body()
    body: {
      url: string;
      method: string;
      headers?: Record<string, string>;
      body?: string;
    },
  ) {
    return this.runnerService.replayRequest(body);
  }

  @Post(':id/scale')
  scaleVUs(
    @Param('id') id: string,
    @Body()
    body: {
      targetVUs?: number;
      delta?: number;
      spikeSec?: number;
    },
  ) {
    return this.runnerService.scaleVUs(id, body);
  }
}

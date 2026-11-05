import { Controller, Get, Post, Put, Delete, Body, Param, NotFoundException } from '@nestjs/common';
import { SchedulerService } from './scheduler.service';
import { TestSchedule } from '../../common/types';

@Controller('api')
export class SchedulerController {
  constructor(private readonly schedulerService: SchedulerService) {}

  @Get('schedules')
  getAll(): TestSchedule[] {
    return this.schedulerService.getAll();
  }

  @Post('schedules')
  create(@Body() body: { name: string; scenarioId: string; cronExpression: string; notifyTelegram?: boolean }): TestSchedule {
    return this.schedulerService.create(body);
  }

  @Put('schedules/:id')
  update(@Param('id') id: string, @Body() body: Partial<TestSchedule>): TestSchedule {
    const updated = this.schedulerService.update(id, body);
    if (!updated) {
      throw new NotFoundException(`Schedule ${id} not found`);
    }
    return updated;
  }

  @Post('schedules/:id/toggle')
  toggle(@Param('id') id: string): TestSchedule {
    const toggled = this.schedulerService.toggle(id);
    if (!toggled) {
      throw new NotFoundException(`Schedule ${id} not found`);
    }
    return toggled;
  }

  @Delete('schedules/:id')
  delete(@Param('id') id: string): { success: boolean } {
    const success = this.schedulerService.delete(id);
    return { success };
  }

  @Post('schedules/:id/run')
  async runSchedule(@Param('id') id: string) {
    return this.schedulerService.runScheduleNow(id);
  }

  /**
   * CI/CD Webhook Trigger Endpoint
   * e.g. curl -X POST http://localhost:3001/api/tests/trigger/:scenarioId
   */
  @Post('tests/trigger/:scenarioId')
  async triggerTestWebhook(
    @Param('scenarioId') scenarioId: string,
    @Body('caller') caller?: string,
  ) {
    return this.schedulerService.triggerScenarioWebhook(scenarioId, caller || 'CI/CD Pipeline');
  }
}

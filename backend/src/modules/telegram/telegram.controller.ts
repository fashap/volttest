import { Controller, Post, Param, Body, NotFoundException } from '@nestjs/common';
import { TelegramService } from './telegram.service';
import { RunnerService } from '../runner/runner.service';

@Controller('api/telegram')
export class TelegramController {
  constructor(
    private readonly telegramService: TelegramService,
    private readonly runnerService: RunnerService,
  ) {}

  @Post('test')
  async testConnection(@Body('chatId') chatId?: string) {
    return this.telegramService.testConnection(chatId);
  }

  @Post('report/:executionId')
  async sendReport(
    @Param('executionId') executionId: string,
    @Body('chatId') chatId?: string,
  ) {
    const execution = this.runnerService.getExecutionById(executionId);
    if (!execution) {
      throw new NotFoundException(`Execution with ID ${executionId} not found`);
    }

    const success = await this.telegramService.sendTestReport(execution, null, chatId);
    return { success, message: success ? 'Report sent to Telegram' : 'Failed to send report' };
  }
}

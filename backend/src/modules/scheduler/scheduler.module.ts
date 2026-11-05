import { Module } from '@nestjs/common';
import { SchedulerService } from './scheduler.service';
import { SchedulerController } from './scheduler.controller';
import { ScenarioModule } from '../scenario/scenario.module';
import { RunnerModule } from '../runner/runner.module';
import { TelegramModule } from '../telegram/telegram.module';

@Module({
  imports: [ScenarioModule, RunnerModule, TelegramModule],
  controllers: [SchedulerController],
  providers: [SchedulerService],
  exports: [SchedulerService],
})
export class SchedulerModule {}

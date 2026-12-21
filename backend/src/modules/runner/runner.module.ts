import { Module, forwardRef } from '@nestjs/common';
import { RunnerController } from './runner.controller';
import { RunnerService } from './runner.service';
import { TranspilerModule } from '../transpiler/transpiler.module';
import { MetricsModule } from '../metrics/metrics.module';
import { TelegramModule } from '../telegram/telegram.module';
import { ScriptLibraryModule } from '../scripts/script-library.module';

@Module({
  imports: [TranspilerModule, MetricsModule, ScriptLibraryModule, forwardRef(() => TelegramModule)],
  controllers: [RunnerController],
  providers: [RunnerService],
  exports: [RunnerService],
})
export class RunnerModule {}


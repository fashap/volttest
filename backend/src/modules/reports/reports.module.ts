import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { PdfRendererService } from './pdf-renderer.service';
import { RunnerModule } from '../runner/runner.module';
import { ScenarioModule } from '../scenario/scenario.module';

@Module({
  imports: [RunnerModule, ScenarioModule],
  controllers: [ReportsController],
  providers: [ReportsService, PdfRendererService],
  exports: [ReportsService],
})
export class ReportsModule {}

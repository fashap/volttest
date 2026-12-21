import { Module } from '@nestjs/common';
import { ScenarioModule } from './modules/scenario/scenario.module';
import { TranspilerModule } from './modules/transpiler/transpiler.module';
import { MetricsModule } from './modules/metrics/metrics.module';
import { RunnerModule } from './modules/runner/runner.module';
import { SystemModule } from './modules/system/system.module';
import { TelegramModule } from './modules/telegram/telegram.module';
import { SchedulerModule } from './modules/scheduler/scheduler.module';
import { ChaosModule } from './modules/chaos/chaos.module';
import { ClusterModule } from './modules/cluster/cluster.module';
import { ScriptLibraryModule } from './modules/scripts/script-library.module';
import { ReportsModule } from './modules/reports/reports.module';

@Module({
  imports: [
    ScenarioModule,
    TranspilerModule,
    MetricsModule,
    RunnerModule,
    SystemModule,
    TelegramModule,
    SchedulerModule,
    ChaosModule,
    ClusterModule,
    ScriptLibraryModule,
    ReportsModule,
  ],
})
export class AppModule {}



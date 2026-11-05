import { Module } from '@nestjs/common';
import { ChaosService } from './chaos.service';
import { ChaosController } from './chaos.controller';

@Module({
  controllers: [ChaosController],
  providers: [ChaosService],
  exports: [ChaosService],
})
export class ChaosModule {}


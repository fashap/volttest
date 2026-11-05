import { Module } from '@nestjs/common';
import { TranspilerService } from './transpiler.service';

@Module({
  providers: [TranspilerService],
  exports: [TranspilerService],
})
export class TranspilerModule {}

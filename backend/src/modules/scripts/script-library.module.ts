import { Module } from '@nestjs/common';
import { ScriptLibraryController } from './script-library.controller';
import { ScriptLibraryService } from './script-library.service';
import { TranspilerModule } from '../transpiler/transpiler.module';

@Module({
  imports: [TranspilerModule],
  controllers: [ScriptLibraryController],
  providers: [ScriptLibraryService],
  exports: [ScriptLibraryService],
})
export class ScriptLibraryModule {}

import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  NotFoundException,
} from '@nestjs/common';
import { ScriptLibraryService } from './script-library.service';
import { SavedScriptEntry, TestScenario } from '../../common/types';

@Controller('api/scripts')
export class ScriptLibraryController {
  constructor(private readonly scriptLibraryService: ScriptLibraryService) {}

  @Get()
  getAll(): SavedScriptEntry[] {
    return this.scriptLibraryService.getAll();
  }

  @Post()
  saveSnapshot(@Body() scenario: TestScenario): SavedScriptEntry {
    return this.scriptLibraryService.upsertFromScenario(scenario, 'manual');
  }

  @Delete(':id')
  deleteScript(@Param('id') id: string): { success: boolean } {
    const deleted = this.scriptLibraryService.delete(id);
    if (!deleted) {
      throw new NotFoundException(`Saved script with ID ${id} not found`);
    }
    return { success: true };
  }
}

import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  NotFoundException,
} from '@nestjs/common';
import { ScenarioService } from './scenario.service';
import { TestScenario } from '../../common/types';

@Controller('api/scenarios')
export class ScenarioController {
  constructor(private readonly scenarioService: ScenarioService) {}

  @Get()
  getAll(): TestScenario[] {
    return this.scenarioService.getAll();
  }

  @Get(':id')
  getById(@Param('id') id: string): TestScenario {
    const scenario = this.scenarioService.getById(id);
    if (!scenario) {
      throw new NotFoundException(`Scenario with ID ${id} not found`);
    }
    return scenario;
  }

  @Post()
  create(@Body() payload: Omit<TestScenario, 'id' | 'createdAt' | 'updatedAt'>): TestScenario {
    return this.scenarioService.create(payload);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() payload: Partial<TestScenario>,
  ): TestScenario {
    const updated = this.scenarioService.update(id, payload);
    if (!updated) {
      throw new NotFoundException(`Scenario with ID ${id} not found`);
    }
    return updated;
  }

  @Delete(':id')
  delete(@Param('id') id: string): { success: boolean } {
    const success = this.scenarioService.delete(id);
    return { success };
  }
}

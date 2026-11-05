import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Req,
  Res,
  All,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ChaosService, ChaosConfig, MockEndpoint } from './chaos.service';

@Controller()
export class ChaosController {
  constructor(private readonly chaosService: ChaosService) {}

  @Get('api/chaos/config')
  getConfig(): ChaosConfig {
    return this.chaosService.getConfig();
  }

  @Post('api/chaos/config')
  updateConfig(@Body() body: Partial<ChaosConfig>): ChaosConfig {
    return this.chaosService.updateConfig(body);
  }

  @Post('api/chaos/mock')
  addMockEndpoint(@Body() body: Omit<MockEndpoint, 'id'>): MockEndpoint {
    return this.chaosService.addMockEndpoint(body);
  }

  @Delete('api/chaos/mock/:id')
  deleteMockEndpoint(@Param('id') id: string): { success: boolean } {
    return { success: this.chaosService.deleteMockEndpoint(id) };
  }

  @All('api/mock/*')
  async handleMockWildcard(@Req() req: Request, @Res() res: Response) {
    const subPath = req.params[0] || req.path.replace(/^\/api\/mock/, '');
    const result = await this.chaosService.handleMock(subPath, req.method);
    res.status(result.statusCode);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-Mock-Engine', 'VoltTest-ChaosMock/1.0');
    res.send(result.body);
  }

  @All('api/mock')
  async handleMockRoot(@Req() req: Request, @Res() res: Response) {
    const result = await this.chaosService.handleMock('/', req.method);
    res.status(result.statusCode);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('X-Mock-Engine', 'VoltTest-ChaosMock/1.0');
    res.send(result.body);
  }
}


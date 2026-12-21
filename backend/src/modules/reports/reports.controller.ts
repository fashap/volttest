import { Body, Controller, Get, Param, Post, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { ReportsService } from './reports.service';
import { PdfRendererService } from './pdf-renderer.service';

@Controller('api/reports')
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly pdfRendererService: PdfRendererService,
  ) {}

  @Get('incidents')
  listIncidents(@Query('minRps') minRps?: string) {
    const parsedMinRps = minRps !== undefined && minRps !== '' ? Number(minRps) : 0;
    return this.reportsService.listIncidents(
      Number.isFinite(parsedMinRps) && parsedMinRps >= 0 ? parsedMinRps : 0,
    );
  }

  @Get('analyze/:executionId')
  analyzeGet(
    @Param('executionId') executionId: string,
    @Query('baselineId') baselineId?: string,
    @Query('minRps') minRps?: string,
    @Query('serverVcpu') serverVcpu?: string,
    @Query('serverRamGb') serverRamGb?: string,
    @Query('envName') envName?: string,
  ) {
    const parsedMinRps = minRps !== undefined && minRps !== '' ? Number(minRps) : 0;
    const parsedVcpu = serverVcpu ? Number(serverVcpu) : undefined;
    const parsedRam = serverRamGb ? Number(serverRamGb) : undefined;
    return this.reportsService.analyzeExecution(executionId, {
      baselineId: baselineId || undefined,
      minRps: Number.isFinite(parsedMinRps) && parsedMinRps >= 0 ? parsedMinRps : 0,
      serverVcpu: parsedVcpu && Number.isFinite(parsedVcpu) && parsedVcpu > 0 ? parsedVcpu : undefined,
      serverRamGb: parsedRam && Number.isFinite(parsedRam) && parsedRam > 0 ? parsedRam : undefined,
      envName: envName || undefined,
    });
  }

  @Post('analyze/:executionId')
  analyzePost(
    @Param('executionId') executionId: string,
    @Body()
    body: {
      baselineId?: string;
      qaNotes?: string;
      minRps?: number;
      serverVcpu?: number;
      serverRamGb?: number;
      envName?: string;
    },
  ) {
    return this.reportsService.analyzeExecution(executionId, body);
  }

  @Post('export-pdf')
  async exportPdf(
    @Body()
    body: {
      executionId: string;
      baselineId?: string;
      qaNotes?: string;
      minRps?: number;
      serverVcpu?: number;
      serverRamGb?: number;
      envName?: string;
    },
    @Res() res: Response,
  ) {
    const report = this.reportsService.analyzeExecution(body.executionId, {
      baselineId: body.baselineId,
      qaNotes: body.qaNotes,
      minRps: body.minRps,
      serverVcpu: body.serverVcpu,
      serverRamGb: body.serverRamGb,
      envName: body.envName,
    });

    const pdfBuffer = await this.pdfRendererService.renderReportPdf(report);
    const safeName = report.execution.scenarioName
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 60);
    const fileName = `Volttest_${safeName || 'Incident_Report'}_${report.execution.id.slice(0, 8)}.pdf`;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', pdfBuffer.length.toString());
    res.send(pdfBuffer);
  }
}

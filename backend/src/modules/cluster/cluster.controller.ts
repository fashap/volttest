import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
} from '@nestjs/common';
import { ClusterService, ClusterNode, ClusterSummary } from './cluster.service';

@Controller('api/cluster')
export class ClusterController {
  constructor(private readonly clusterService: ClusterService) {}

  @Get('nodes')
  getNodes(): ClusterNode[] {
    return this.clusterService.getNodes();
  }

  @Get('summary')
  getSummary(): ClusterSummary {
    return this.clusterService.getSummary();
  }

  @Post('nodes')
  addNode(
    @Body()
    body: Omit<ClusterNode, 'id' | 'isMaster' | 'lastHeartbeat'>,
  ): ClusterNode {
    return this.clusterService.addNode(body);
  }

  @Post('nodes/:id/toggle')
  toggleNode(@Param('id') id: string) {
    return this.clusterService.toggleNode(id);
  }

  @Delete('nodes/:id')
  deleteNode(@Param('id') id: string) {
    return { success: this.clusterService.deleteNode(id) };
  }

  @Post('strategy')
  updateStrategy(@Body('strategy') strategy: 'even' | 'weighted' | 'latency_optimized') {
    return this.clusterService.updateStrategy(strategy);
  }
}


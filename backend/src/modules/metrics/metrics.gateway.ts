import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { MetricSnapshot, RequestLogSample, TestExecution } from '../../common/types';

@WebSocketGateway({
  cors: {
    origin: '*',
  },
})
export class MetricsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  handleConnection(client: Socket) {
    // console.log(`[WebSocket] Client connected: ${client.id}`);
  }

  handleDisconnect(client: Socket) {
    // console.log(`[WebSocket] Client disconnected: ${client.id}`);
  }

  /**
   * Broadcast metric snapshot to all connected clients
   */
  broadcastMetric(executionId: string, metric: MetricSnapshot) {
    if (this.server) {
      this.server.emit('metrics:tick', { executionId, ...metric });
    }
  }

  /**
   * Broadcast SLA compliance status
   */
  broadcastSlaStatus(executionId: string, passed: boolean, violations: string[]) {
    if (this.server) {
      this.server.emit('test:sla', { executionId, passed, violations });
    }
  }

  /**
   * Broadcast test execution status change
   */
  broadcastStatus(executionId: string, status: TestExecution['status'], details?: any) {
    if (this.server) {
      this.server.emit('test:status', { executionId, status, details });
    }
  }

  /**
   * Broadcast sampled request/response log
   */
  broadcastLogSample(log: RequestLogSample) {
    if (this.server) {
      this.server.emit('log:sample', log);
    }
  }

  /**
   * Broadcast raw terminal output line
   */
  broadcastRawOutput(executionId: string, line: string) {
    if (this.server) {
      this.server.emit('test:stdout', { executionId, line });
    }
  }
}

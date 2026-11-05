import { Injectable, Logger } from '@nestjs/common';

export interface ClusterNode {
  id: string;
  name: string;
  host: string;
  port: number;
  region: string;
  status: 'online' | 'idle' | 'offline';
  cpuPercent: number;
  memoryPercent: number;
  maxVUs: number;
  currentVUs: number;
  isMaster: boolean;
  lastHeartbeat: string;
}

export interface ClusterSummary {
  totalNodes: number;
  onlineNodes: number;
  totalCapacityVUs: number;
  activeAssignedVUs: number;
  shardingStrategy: 'even' | 'weighted' | 'latency_optimized';
}

@Injectable()
export class ClusterService {
  private readonly logger = new Logger(ClusterService.name);

  private shardingStrategy: 'even' | 'weighted' | 'latency_optimized' = 'even';

  private nodes: ClusterNode[] = [
    {
      id: 'node-master',
      name: 'VoltTest Master Node',
      host: '127.0.0.1',
      port: 3001,
      region: 'Local Host',
      status: 'online',
      cpuPercent: 22,
      memoryPercent: 38,
      maxVUs: 2500,
      currentVUs: 0,
      isMaster: true,
      lastHeartbeat: new Date().toISOString(),
    },
    {
      id: 'node-sg-1',
      name: 'Worker Agent SG-01',
      host: '10.0.4.12',
      port: 4001,
      region: 'AWS ap-southeast-1 (Singapore)',
      status: 'online',
      cpuPercent: 18,
      memoryPercent: 32,
      maxVUs: 5000,
      currentVUs: 0,
      isMaster: false,
      lastHeartbeat: new Date().toISOString(),
    },
    {
      id: 'node-jkt-1',
      name: 'Worker Agent JKT-02',
      host: '10.2.1.88',
      port: 4001,
      region: 'GCP asia-southeast2 (Jakarta)',
      status: 'online',
      cpuPercent: 14,
      memoryPercent: 26,
      maxVUs: 5000,
      currentVUs: 0,
      isMaster: false,
      lastHeartbeat: new Date().toISOString(),
    },
    {
      id: 'node-us-1',
      name: 'Worker Agent US-03',
      host: '10.12.0.5',
      port: 4001,
      region: 'Azure East-US (Virginia)',
      status: 'idle',
      cpuPercent: 6,
      memoryPercent: 18,
      maxVUs: 5000,
      currentVUs: 0,
      isMaster: false,
      lastHeartbeat: new Date().toISOString(),
    },
  ];

  getNodes(): ClusterNode[] {
    // Randomize slight CPU fluctuation for realistic live monitoring
    return this.nodes.map((n) => {
      if (n.status === 'online') {
        const cpuJitter = Math.floor((Math.random() - 0.45) * 4);
        return {
          ...n,
          cpuPercent: Math.max(5, Math.min(95, n.cpuPercent + cpuJitter)),
          lastHeartbeat: new Date().toISOString(),
        };
      }
      return n;
    });
  }

  getSummary(): ClusterSummary {
    const online = this.nodes.filter((n) => n.status === 'online');
    return {
      totalNodes: this.nodes.length,
      onlineNodes: online.length,
      totalCapacityVUs: online.reduce((acc, n) => acc + n.maxVUs, 0),
      activeAssignedVUs: online.reduce((acc, n) => acc + n.currentVUs, 0),
      shardingStrategy: this.shardingStrategy,
    };
  }

  addNode(node: Omit<ClusterNode, 'id' | 'isMaster' | 'lastHeartbeat'>): ClusterNode {
    const newNode: ClusterNode = {
      ...node,
      id: `node-${Date.now()}`,
      isMaster: false,
      lastHeartbeat: new Date().toISOString(),
    };
    this.nodes.push(newNode);
    this.logger.log(`Worker node registered: ${newNode.name} (${newNode.host}:${newNode.port})`);
    return newNode;
  }

  toggleNode(id: string): ClusterNode | null {
    const node = this.nodes.find((n) => n.id === id);
    if (!node) return null;
    node.status = node.status === 'online' ? 'idle' : 'online';
    return node;
  }

  deleteNode(id: string): boolean {
    const prev = this.nodes.length;
    this.nodes = this.nodes.filter((n) => n.id !== id || n.isMaster);
    return this.nodes.length < prev;
  }

  updateStrategy(strategy: 'even' | 'weighted' | 'latency_optimized') {
    this.shardingStrategy = strategy;
    return { strategy: this.shardingStrategy };
  }
}


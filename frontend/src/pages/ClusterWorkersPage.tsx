import React, { useState, useEffect } from 'react';
import {
  Globe,
  Server,
  Cpu,
  Activity,
  Plus,
  Trash2,
  Copy,
  Check,
  RefreshCw,
  Power,
  Sliders,
  ShieldCheck,
  Layers,
  Terminal,
} from 'lucide-react';
import * as api from '../services/api';

interface ClusterNode {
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

interface ClusterSummary {
  totalNodes: number;
  onlineNodes: number;
  totalCapacityVUs: number;
  activeAssignedVUs: number;
  shardingStrategy: 'even' | 'weighted' | 'latency_optimized';
}

export const ClusterWorkersPage: React.FC = () => {
  const [nodes, setNodes] = useState<ClusterNode[]>([]);
  const [summary, setSummary] = useState<ClusterSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedDocker, setCopiedDocker] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  // New Node Form
  const [nodeName, setNodeName] = useState('');
  const [nodeHost, setNodeHost] = useState('192.168.1.100');
  const [nodePort, setNodePort] = useState(4001);
  const [nodeRegion, setNodeRegion] = useState('AWS ap-southeast-3 (Jakarta)');
  const [nodeMaxVUs, setNodeMaxVUs] = useState(5000);

  const fetchCluster = async () => {
    try {
      const [nodesData, summaryData] = await Promise.all([
        api.getClusterNodes(),
        api.getClusterSummary(),
      ]);
      setNodes(nodesData);
      setSummary(summaryData);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCluster();
    const interval = setInterval(fetchCluster, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleToggleNode = async (id: string) => {
    try {
      await api.toggleClusterNode(id);
      fetchCluster();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteNode = async (id: string) => {
    try {
      await api.deleteClusterNode(id);
      fetchCluster();
    } catch (err) {
      console.error(err);
    }
  };

  const handleStrategyChange = async (strategy: 'even' | 'weighted' | 'latency_optimized') => {
    try {
      await api.updateClusterStrategy(strategy);
      fetchCluster();
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddNode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.addClusterNode({
        name: nodeName || 'Worker Agent Node',
        host: nodeHost,
        port: Number(nodePort),
        region: nodeRegion,
        status: 'online',
        cpuPercent: 12,
        memoryPercent: 25,
        maxVUs: Number(nodeMaxVUs),
        currentVUs: 0,
      });
      setShowAddModal(false);
      setNodeName('');
      fetchCluster();
    } catch (err) {
      console.error(err);
    }
  };

  const dockerCommand =
    'docker run -d --name volttest-worker -e MASTER_URL="http://192.168.1.5:3001" -e REGION="Jakarta" -p 4001:4001 volttest/worker-agent:latest';

  const handleCopyDocker = () => {
    navigator.clipboard.writeText(dockerCommand);
    setCopiedDocker(true);
    setTimeout(() => setCopiedDocker(false), 2000);
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 space-y-6 animate-fadeIn">
      {/* Header */}
      <div className="bg-[#1a2030] p-4 sm:p-6 rounded-2xl border border-[#2a3348] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <Globe className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Multi-Agent Load Orchestration
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight mt-0.5">
            Distributed Workers &amp; Cluster Nodes
          </h1>
          <p className="text-xs text-slate-400">
            Sebarkan beban Virtual Users secara masif ke beberapa worker agent lintas server atau region cloud tanpa membebani laptop lokal.
          </p>
        </div>

        <div className="flex items-center space-x-2.5 self-start md:self-auto">
          <button
            onClick={fetchCluster}
            className="p-2 rounded-xl bg-[#141721] hover:bg-[#202738] border border-[#2a3348] text-slate-300 transition-colors"
            title="Refresh Heartbeat"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs shadow-md transition-all active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Daftarkan Worker</span>
          </button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-1">
          <span className="text-xs text-slate-400 font-medium">Total Kapasitas Cluster</span>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold font-mono text-cyan-400">
              {summary ? summary.totalCapacityVUs.toLocaleString() : '17,500'}
            </span>
            <span className="text-xs text-slate-400 font-sans">Max VUs</span>
          </div>
        </div>

        <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-1">
          <span className="text-xs text-slate-400 font-medium">Worker Nodes Aktif</span>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold font-mono text-emerald-400">
              {summary ? `${summary.onlineNodes} / ${summary.totalNodes}` : '3 / 4'}
            </span>
            <span className="text-xs text-slate-400 font-sans">Online</span>
          </div>
        </div>

        <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-1">
          <span className="text-xs text-slate-400 font-medium">Beban Virtual Users Berjalan</span>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold font-mono text-indigo-400">
              {summary ? summary.activeAssignedVUs : 0}
            </span>
            <span className="text-xs text-slate-400 font-sans">VUs Terdistribusi</span>
          </div>
        </div>

        <div className="bg-[#1a2030] p-4 sm:p-5 rounded-2xl border border-[#2a3348] space-y-1">
          <span className="text-xs text-slate-400 font-medium">Strategi Sharding Trafik</span>
          <div className="pt-0.5">
            <select
              value={summary?.shardingStrategy || 'even'}
              onChange={(e) => handleStrategyChange(e.target.value as any)}
              className="bg-[#141721] text-xs font-semibold text-slate-200 border border-[#2a3348] rounded-lg px-2.5 py-1 focus:outline-none focus:border-brand-500 font-sans cursor-pointer w-full"
            >
              <option value="even">Even Sharding (50/50)</option>
              <option value="weighted">Weighted Capacity</option>
              <option value="latency_optimized">Latency Optimized</option>
            </select>
          </div>
        </div>
      </div>

      {/* Cluster Nodes Table */}
      <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] overflow-hidden space-y-0">
        <div className="p-4 sm:p-5 border-b border-[#263045] flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Server className="w-4 h-4 text-brand-400" />
            <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
              Daftar Worker Generator Nodes
            </h2>
          </div>
          <span className="text-xs text-slate-400 font-mono">
            Auto-Heartbeat Discovery (5s)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#141721] text-slate-400 font-semibold border-b border-[#263045] text-[11px]">
              <tr>
                <th className="px-5 py-3">Node Name &amp; Host</th>
                <th className="px-5 py-3">Region / Location</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3">CPU Usage</th>
                <th className="px-5 py-3">RAM Usage</th>
                <th className="px-5 py-3">Kapasitas Max</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263045] font-mono">
              {nodes.map((node) => {
                const isOnline = node.status === 'online';

                return (
                  <tr key={node.id} className="hover:bg-[#202738] transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center space-x-2">
                        <span className="font-sans font-bold text-slate-100">{node.name}</span>
                        {node.isMaster && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                            MASTER
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {node.host}:{node.port}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 font-sans text-slate-300">{node.region}</td>

                    <td className="px-5 py-3.5 font-sans">
                      <span
                        className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isOnline
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : 'bg-slate-700/40 text-slate-400 border border-slate-600/40'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                          }`}
                        ></span>
                        <span className="uppercase">{node.status}</span>
                      </span>
                    </td>

                    <td className="px-5 py-3.5">
                      <div className="flex items-center space-x-2">
                        <div className="w-16 h-1.5 bg-[#10131d] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              node.cpuPercent > 80 ? 'bg-rose-500' : 'bg-cyan-400'
                            }`}
                            style={{ width: `${node.cpuPercent}%` }}
                          />
                        </div>
                        <span className="text-slate-300 text-[11px]">{node.cpuPercent}%</span>
                      </div>
                    </td>

                    <td className="px-5 py-3.5 text-slate-300">{node.memoryPercent}%</td>

                    <td className="px-5 py-3.5 font-bold text-cyan-400">
                      {node.maxVUs.toLocaleString()} VUs
                    </td>

                    <td className="px-5 py-3.5 text-right font-sans">
                      <div className="flex items-center justify-end space-x-1.5">
                        {!node.isMaster && (
                          <>
                            <button
                              onClick={() => handleToggleNode(node.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#28324a] transition-colors"
                              title={isOnline ? 'Set Idle' : 'Set Online'}
                            >
                              <Power className={`w-3.5 h-3.5 ${isOnline ? 'text-emerald-400' : ''}`} />
                            </button>
                            <button
                              onClick={() => handleDeleteNode(node.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-[#28324a] transition-colors"
                              title="Hapus Node"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {node.isMaster && (
                          <span className="text-[10px] text-slate-500 italic">Protected</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Deployment Snippet */}
      <div className="bg-[#1a2030] rounded-2xl border border-[#2a3348] p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Terminal className="w-4 h-4 text-indigo-400" />
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              1-Line Docker Deployment Worker Agent
            </h3>
          </div>
          <button
            onClick={handleCopyDocker}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-[#242d42] hover:bg-[#2c3750] text-slate-200 text-xs font-semibold transition-colors border border-[#374463]"
          >
            {copiedDocker ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedDocker ? 'Tersalin!' : 'Salin Perintah'}</span>
          </button>
        </div>

        <p className="text-xs text-slate-400">
          Jalankan perintah ini di VPS/server remote (AWS, GCP, DigitalOcean) untuk menambahkan node komputasi baru ke dalam cluster VoltTest secara otomatis:
        </p>

        <pre className="p-3.5 bg-[#121622] rounded-xl border border-[#263045] text-cyan-300 font-mono text-xs overflow-x-auto whitespace-pre-wrap">
          {dockerCommand}
        </pre>
      </div>

      {/* Add Worker Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fadeIn">
          <div className="w-full max-w-lg bg-[#181d2a] rounded-2xl border border-[#2e384e] shadow-2xl p-5 sm:p-6 space-y-4">
            <h3 className="text-base font-bold text-white tracking-tight">
              Daftarkan Worker Node Baru
            </h3>

            <form onSubmit={handleAddNode} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="text-slate-300 font-semibold">Nama Worker Node:</label>
                <input
                  type="text"
                  value={nodeName}
                  onChange={(e) => setNodeName(e.target.value)}
                  placeholder="Misal: Worker Agent JKT-03"
                  className="w-full bg-[#121622] text-slate-200 border border-[#2a3348] rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-brand-500"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2 space-y-1">
                  <label className="text-slate-300 font-semibold">Host / IP Address:</label>
                  <input
                    type="text"
                    value={nodeHost}
                    onChange={(e) => setNodeHost(e.target.value)}
                    placeholder="192.168.1.100"
                    className="w-full bg-[#121622] text-slate-200 border border-[#2a3348] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-brand-500"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-slate-300 font-semibold">Port:</label>
                  <input
                    type="number"
                    value={nodePort}
                    onChange={(e) => setNodePort(Number(e.target.value))}
                    className="w-full bg-[#121622] text-slate-200 border border-[#2a3348] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-brand-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-semibold">Region / Cloud Provider:</label>
                <input
                  type="text"
                  value={nodeRegion}
                  onChange={(e) => setNodeRegion(e.target.value)}
                  placeholder="AWS ap-southeast-3 (Jakarta)"
                  className="w-full bg-[#121622] text-slate-200 border border-[#2a3348] rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="space-y-1">
                <label className="text-slate-300 font-semibold">Kapasitas Max VUs:</label>
                <input
                  type="number"
                  value={nodeMaxVUs}
                  onChange={(e) => setNodeMaxVUs(Number(e.target.value))}
                  className="w-full bg-[#121622] text-slate-200 border border-[#2a3348] rounded-xl px-3 py-2 text-xs font-mono focus:outline-none focus:border-brand-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-[#263045]">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl text-slate-400 hover:text-white font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold transition-all shadow-md"
                >
                  Daftarkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};


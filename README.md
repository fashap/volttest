<div align="center">

  <img src="frontend/src/assets/volttest-icon.png" alt="Volttest Logo" width="110" style="border-radius: 24px; box-shadow: 0 10px 40px rgba(6, 182, 212, 0.35);" />

  # Volttest Peak Resilience
  ### Enterprise-Grade Hybrid Load Testing Orchestrator & Chaos Engineering Platform

  <p align="center">
    <strong>Bridge the gap between massive-scale stress testing and software resilience.</strong><br/>
    Combines the ultra-high concurrency of <b>k6 (Go)</b> with the complex multi-step scripting flexibility of <b>Locust (Python)</b> into a unified, real-time visual orchestration workspace.
  </p>

  <p align="center">
    <a href="#-key-features">Key Features</a> •
    <a href="#-architecture--tech-stack">Architecture</a> •
    <a href="#-quick-start">Quick Start</a> •
    <a href="#-traffic-shaping-profiles">Traffic Profiles</a> •
    <a href="#-license">License</a>
  </p>

  [![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
  [![React](https://img.shields.io/badge/React_18-Vite_8-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
  [![NestJS](https://img.shields.io/badge/NestJS-10.0-E0234E?style=for-the-badge&logo=nestjs&logoColor=white)](https://nestjs.com/)
  [![k6](https://img.shields.io/badge/k6_Engine-Go_Native-7D64FF?style=for-the-badge&logo=k6&logoColor=white)](https://k6.io/)
  [![Locust](https://img.shields.io/badge/Locust_Engine-Python_Native-84D620?style=for-the-badge&logo=python&logoColor=white)](https://locust.io/)
  [![Tailwind CSS](https://img.shields.io/badge/Tailwind-3.4-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
  [![License](https://img.shields.io/badge/License-MIT-emerald?style=for-the-badge)](LICENSE)

</div>

---

## ⚡ Executive Overview

**Volttest** is an enterprise-grade performance evaluation and resilience engineering platform engineered to eliminate blind spots in high-throughput architectures. Instead of forcing teams into a single testing philosophy, Volttest delivers a dual-engine transpilation workspace:

1. **Native Go Concurrency via k6**: Ultra-low memory footprint, multi-threaded virtual user scaling, and high-precision nanosecond timings.
2. **Dynamic Flow Orchestration via Locust**: Expressive Python scripting, complex state machines, chained authentication tokens, and distributed task weights.

Whether deploying microservices, payment gateways, or real-time event brokers, Volttest provides automated capacity limit detection, chaos fault injection, and hardware telemetry without writing repetitive boilerplate scripts.

---

## 🚀 Key Features

### 🔄 Dual-Engine Visual Transpiler (k6 & Locust)
* **Zero-Code Workflow Builder**: Construct chained multi-step user journeys with dynamic variable extractors (`data.token`, `headers.cookie`) and parameter substitution (`{{token}}`).
* **CSV Data Feeder**: Inject external datasets (users, SKUs, credentials) with automatic column mapping and live snippet variables.
* **Bi-Directional Code Export**: Instant preview and download of compiled JavaScript (`k6.js`) and Python (`locustfile.py`) scripts.

### 🎯 Automated Capacity & "Breakpoint Finder"
* **Adaptive Step-Ramp Profiles**: Automatically stairs up concurrency (`startVUs` ➔ `+stepVUs` per interval) until system saturation.
* **Auto-Limit Degradation Detector**: Dynamically detects the exact safe throughput ceiling before p95 latency breaches thresholds or error rates elevate.
* **Capacity Sizing Verdict**: Generates immediate SRE recommendations on safe sustained concurrency (Safe VUs limit & Peak RPS).

### 📡 Remote Target Server Real Telemetry
* **Native Prometheus & Exporter Connector**: Connect directly to Prometheus Node Exporters (`:9100`), Spring Boot Actuators (`/actuator/prometheus`), or custom HTTP metric agents.
* **Hardware Isolation**: Separates tester host laptop resource overhead from destination server infrastructure metrics (Target CPU %, RAM usage, Open TCP sockets, Disk I/O).
* **Baseline vs. Peak Analytics**: Automated hardware impact delta tracking.

### 🛡️ Multi-Criteria Assertions & Functional Validation
* **Layered Verification Criteria**: Validate HTTP Status Codes, Response Time thresholds, nested JSON path values (`data.success == true`), and HTTP response headers.
* **Native Check Integration**: Transpiles automatically into k6 `check(...)` blocks and Locust `response.failure(...)` guards.
* **Real-Time Pass-Rate KPIs**: Live assertion success tracking on both the Monitoring Dashboard and Log Debugger.

### 💥 Chaos Engineering Sandbox
* **Fault Injection Simulation**: Evaluate architecture resilience before outages occur in production.
* **Latency Jitter & Spikes**: Introduce synthetic network lag and jitter distributions.
* **Packet Loss & Rate Throttling**: Simulate packet drops and bandwidth bottlenecks.
* **HTTP Error Injection**: Force random 500 Internal Server Errors, 502 Bad Gateways, or connection timeouts.

### 🌐 Distributed Worker Cluster Orchestration
* **Multi-Node Swarm**: Coordinate load across geographically distributed remote nodes.
* **Load Distribution Strategies**: Weighted allocation, Round Robin, or dynamic Auto-Balance based on worker CPU capacity.
* **Real-time Node Health**: Heartbeat polling, latency diagnostics, and instant node isolation.

### 🤖 Smart Root Cause Classifier (AI Triage Matrix)
* **Tri-Pillar Root Cause Analysis**: Evaluates whether performance degradation stems from:
  1. *Database & Query Saturation* (latency spikes without HTTP status anomalies).
  2. *Server & Infra Resource Exhaustion* (socket pool starvation, thread exhaustion).
  3. *Payload & Network Serialization* (oversized response payloads, bandwidth clipping).

### 📱 Automated Scheduler & Telegram PDF Audits
* **Cron-Based Recurring Runs**: Automate overnight and pre-release stress regressions.
* **Instant Telegram Alerts**: Real-time test completion webhooks with executive summary KPI payloads.
* **Executive PDF Audit Reports**: Export publication-ready, bank-grade PDF reports with dark/light themes, SLA audit checklists, and performance graphs.

### 🔍 Real-Time Request Debugger & 1-Click cURL Replay
* **Deep Packet Inspection**: Inspect full request/response headers and JSON payloads for failed or sampled requests.
* **1-Click Terminal Reproduction**: Instant generation of copy-pasteable `curl` commands.
* **Live Replay Sandbox**: Re-fire isolated requests directly from the dashboard to verify instant bugfixes.

---

## 🛠️ Architecture & Tech Stack

```
                     ┌────────────────────────────────────────┐
                     │          Volttest Dashboard UI         │
                     │  (React 18 + Vite + Tailwind + ECharts)│
                     └───────────────────┬────────────────────┘
                                         │ WebSocket / REST
                     ┌───────────────────▼────────────────────┐
                     │       Volttest Orchestrator API        │
                     │              (NestJS 10)               │
                     └───────┬────────────────────────┬───────┘
                             │                        │
             ┌───────────────▼────────┐      ┌────────▼──────────────┐
             │       k6 Engine        │      │     Locust Engine     │
             │   (Go Native Runner)   │      │ (Python Native Runner)│
             └───────────────┬────────┘      └────────┬──────────────┘
                             │                        │
                             └───────────┬────────────┘
                                         │ Distributed Load
                                ┌────────▼────────┐
                                │  Target Server  │
                                │   (Prometheus   │
                                │ Node Exporter)  │
                                └─────────────────┘
```

| Layer | Technologies | Description |
| :--- | :--- | :--- |
| **Frontend UI** | React 18, TypeScript, Vite, Tailwind CSS, Apache ECharts | High-fps telemetry visualization and responsive control dashboard |
| **Backend Core** | NestJS 10, WebSocket (Socket.IO), Axios, Node.js Native Process API | Event-driven test orchestration, metrics aggregation and live dispatch |
| **Engines** | k6 v0.56+ (Go), Locust 2.46+ (Python) | High-concurrency throughput and complex flow testing |
| **Telemetry** | Prometheus Exporter Protocol, Spring Boot Actuator | Real-time destination hardware telemetry monitoring |

---

## ⚡ Quick Start

### Prerequisites
* [Node.js](https://nodejs.org/) v18.0.0 or higher
* [k6](https://k6.io/docs/get-started/installation/) *(optional for k6 test runs)*
* [Python 3.10+](https://www.python.org/) & `pip install locust` *(optional for Locust test runs)*

### 1. Clone Repository
```bash
git clone https://github.com/fashap/volttest.git
cd volttest
```

### 2. Start Backend Orchestrator (NestJS)
```bash
npm install --prefix backend
npm run start:dev --prefix backend
# API and WebSocket running at http://localhost:3001
```

### 3. Start Frontend Dashboard (Vite + React)
In a separate terminal window:
```bash
npm install --prefix frontend
npm run dev --prefix frontend
# Dashboard running at http://localhost:5173
```

Open your browser at **`http://localhost:5173`** to access the workspace.

---

## 📊 Traffic Shaping Profiles

| Profile | Behavior | Recommended Use Case |
| :--- | :--- | :--- |
| **Constant** | Sustains constant target VUs for fixed duration | Baseline benchmarks, SLA compliance, memory leak checks |
| **Ramp-Up** | Smooth linear climb from 0 to target VUs | Organic traffic growth, auto-scaler trigger verification |
| **Spike** | Extreme load surge over short interval | Flash sales, viral marketing surges, DDOS resiliency |
| **Breakpoint** | Staircase incremental steps with auto-trip | Finding safe capacity limits and maximum breaking points |

---

## 🤝 Contributing

Contributions are welcome! If you have suggestions or want to add features, feel free to open an issue or submit a pull request:

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/AmazingFeature`)
3. Commit your Changes (`git commit -m 'feat: add AmazingFeature'`)
4. Push to the Branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

<div align="center">
  <sub>Built with precision for High-Resilience Engineering by <a href="https://github.com/fashap">Fasha Patria</a>.</sub>
</div>


# EcoLoop AI — Autonomous Building Energy Management Agent

> **EcoLoop AI** is an autonomous closed-loop building energy management agent powered by an open-source LLM (Llama 3.1 8B via Groq) and the open-source [LBNL-ETA EnergyPlus-MCP Server](https://github.com/LBNL-ETA/EnergyPlus-MCP). It optimizes building electricity consumption while strictly maintaining occupant thermal comfort (21.0–24.0°C) and operational office standards.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10%2B-blue.svg)](https://www.python.org/)
[![EnergyPlus 26.1.0](https://img.shields.io/badge/EnergyPlus-26.1.0-green.svg)](https://energyplus.net/)
[![MCP Compliant](https://img.shields.io/badge/MCP-1.0-purple.svg)](https://modelcontextprotocol.io/)

---

## 📑 Table of Contents
- [Problem Statement](#-problem-statement)
- [Key Features](#-key-features)
- [System Architecture](#-system-architecture)
- [System Workflow](#-system-workflow)
- [Technologies Used](#-technologies-used)
- [Folder Structure](#-folder-structure)
- [Installation](#-installation)
- [Configuration](#-configuration)
- [Running the Project](#-running-the-project)
- [Demo Instructions](#-demo-instructions)
- [Example Optimization Loop](#-example-optimization-loop)
- [Empirical Results](#-empirical-results)
- [Acknowledgements](#-acknowledgements--credits)
- [License](#-license)

---

## 🎯 Problem Statement

Commercial buildings account for nearly 40% of global primary energy consumption, with Heating, Ventilation, and Air Conditioning (HVAC) and lighting representing over 60% of total commercial building energy usage. Traditional Building Management Systems (BMS) rely on static, rule-based schedules that fail to adapt dynamically to occupancy changes, thermal inertia, or multi-variable interactions. 

**EcoLoop AI** bridges this gap by combining physics-based simulation (EnergyPlus) with an autonomous reasoning agent (Llama 3.1 8B via Groq) using the Model Context Protocol (MCP). The agent iteratively optimizes equipment and lighting power densities while guaranteeing occupant comfort.

---

## 🌟 Key Features

- **Closed-Loop Simulation Control**: Autonomous iteration loop connecting EnergyPlus simulation physics with real-time LLM feedback.
- **Strict Priority Decision Tree Prompt**: 5-level rule evaluation procedure preventing LLM hallucinations and guaranteeing monotonic convergence.
- **Long-Term Memory (Global Best State)**: Precalculates and tracks the global optimum across iterations to enable instant recovery from non-optimal moves.
- **Hard Bounds Safety Layer**: Strict physical range clamping (`6.0–10.0 W/m²` Equipment, `6.0–9.0 W/m²` Lighting) enforcing occupied office standards regardless of LLM proposals.
- **Model Context Protocol (MCP) Integration**: Standardized stdio protocol connecting Python orchestration with a Dockerized EnergyPlus MCP tool server.
- **Interactive React Dashboard**: Real-time visualization of kWh savings, thermal comfort status, iteration timeline, and reasoning telemetry.

---

## 🏗️ System Architecture

> **Detailed System Architecture**: For full technical specifications, component topologies, and per-iteration data contracts, see [docs/Architecture.md](docs/Architecture.md).

```mermaid
flowchart TD
    subgraph Client ["User Interface"]
        UI["Frontend Dashboard (React + Vite + TailwindCSS + Recharts)"]
    end

    subgraph Backend ["FastAPI Backend (api.py)"]
        API["REST API & SSE Endpoints (/status, /metrics, /timeline, /results)"]
    end

    subgraph Agent ["Agent Core Orchestrator (agent_core.py)"]
        RESET["1. Pristine Baseline Reset (copy_file & Hard Stock Assertion)"]
        EXTRACT["2. Metrics Extractor (Meter CSV & Variable CSV Stems)"]
        STATE["3. Python Shared State & Long-Term Memory Engine"]
        LLM["4. Groq LLM Decision Engine (Llama-3.1-8B-Instant)"]
        SAFETY["5. Safety & Comfort Gate (Hard Bounds Clamping)"]
    end

    subgraph MCP ["MCP Server Integration"]
        MCP_SERVER["EnergyPlus MCP Server (Docker StdIO Transport)"]
        EPLUS["EnergyPlus 26.1 Simulation Engine"]
    end

    UI <-->|HTTP REST & SSE Events| API
    API <-->|Loop Controller| RESET
    RESET --> EXTRACT
    EXTRACT --> STATE
    STATE -->|Precomputed Helper Metrics & Global Best Context| LLM
    LLM -->|Multi-Variable Proposal: Eq & Lt| SAFETY
    SAFETY -->|Approved / Clamped Action Vector| MCP_SERVER
    MCP_SERVER -->|modify_electric_equipment & modify_lights| EPLUS
    EPLUS -->|Simulated CSV Time-Series Output| EXTRACT
```

---

## 🔄 System Workflow

1. **Baseline Initialization**: The engine resets the IDF file from master stock defaults (`10.0 W/m²` Equipment, `15.0 W/m²` Lighting / 7,500 W total) and executes a baseline EnergyPlus simulation.
2. **Python Precomputation**:
   - Calculates meter electricity consumption (`kWh`) and average zone temperature (`°C`).
   - Evaluates boolean limit flags (`equipment_at_min`, `lighting_at_min`).
   - Updates **Global Best State** (`best_kwh`, `best_action`, `delta_from_best_kwh`, `is_global_best`).
3. **LLM Decision Step**: Groq LLM evaluates the state against a **5-Priority Decision Tree**:
   - *Priority 1*: If Equipment `at_min = True` → Hold Equipment at `6.0 W/m²`.
   - *Priority 2*: If Lighting `at_min = True` → Hold Lighting at `6.0 W/m²`.
   - *Priority 3*: If `is_global_best = True` AND both at min → Exploit Global Optimum.
   - *Priority 4*: If `is_global_best = False` → Revert toward Global Best Vector.
   - *Priority 5*: If `is_global_best = True` AND variable not at min → Exploration Step Down.
4. **Safety & Comfort Gate**: Hard clamps proposed control vectors to physical bounds (`6.0–10.0 W/m²` Equipment, `6.0–9.0 W/m²` Lighting).
5. **MCP Modification**: Calls `modify_electric_equipment` and `modify_lights` tools via Stdio MCP Client to update the IDF file.
6. **Re-Simulation & Dashboard Telemetry**: Re-runs EnergyPlus simulation and streams real-time updates to the React frontend dashboard via REST API.

---

## 🛠️ Technologies Used

- **AI Core**: Groq Cloud API (`llama-3.1-8b-instant`)
- **Simulation Engine**: EnergyPlus 26.1.0 (via Docker container)
- **MCP Tool Server**: Based on open-source [LBNL-ETA EnergyPlus-MCP Server](https://github.com/LBNL-ETA/EnergyPlus-MCP) by Lawrence Berkeley National Laboratory
- **Protocol**: Model Context Protocol (MCP) Python SDK
- **Backend Framework**: FastAPI (Uvicorn server)
- **Data Analysis**: Pandas, NumPy
- **Frontend Framework**: React 18, Vite, TailwindCSS, Lucide Icons
- **Language**: Python 3.10+, TypeScript

---

## 📂 Folder Structure

```text
EnergyPlus-MCP/
├── agent_core.py             # Core Python orchestration, metrics precomputing & LLM prompt logic
├── api.py                    # FastAPI REST API backend (exposing /status, /metrics, /timeline)
├── eco_loop.py               # Standalone CLI orchestration script
├── energy_log.json           # Active simulation trajectory telemetry log
├── requirements.txt          # Python dependencies
├── .env.example              # Environment variable template
├── docs/                     # Comprehensive architectural documentation
│   ├── Architecture.md       # High-level architecture & component roles
│   ├── Workflow.md           # Step-by-step iteration lifecycle & state machine
│   ├── PromptDesign.md       # Priority decision tree prompt design specification
│   ├── SafetyLayer.md        # Safety gate implementation & physical bounds
│   └── GlobalBestMemory.md   # Long-term memory & global optimum tracking
├── energyplus-mcp-server/    # Dockerized MCP Tool Server
│   ├── server.py             # MCP server implementation (35 EnergyPlus tools)
│   └── sample_files/         # Pristine 5ZoneAirCooled IDF & weather files
└── frontend/                 # React Vite Dashboard
    ├── src/                  # Components, charts, and API hooks
    └── package.json          # Node dependencies
```

---

## 💻 Installation

### 1. Prerequisites
- Docker Desktop (running)
- Python 3.10+
- Node.js 18+
- Groq API Key (Free from [Groq Console](https://console.groq.com/keys))

### 2. Clone & Setup Python Environment
```bash
git clone https://github.com/your-username/EnergyPlus-MCP.git
cd EnergyPlus-MCP

# Create & activate virtual environment
python3 -m venv .venv
source .venv/bin/activate

# Install requirements
pip install -r requirements.txt
```

### 3. Build EnergyPlus MCP Docker Container
```bash
docker build -t energyplus-mcp-dev -f energyplus-mcp-server/.devcontainer/Dockerfile energyplus-mcp-server
```

### 4. Configure Environment Variables
```bash
cp .env.example .env
# Edit .env and set your GROQ_API_KEY:
# GROQ_API_KEY="gsk_..."
```

---

## ⚙️ Configuration

Environment parameters configured in `.env` and `agent_core.py`:

| Parameter | Default Value | Description |
| :--- | :--- | :--- |
| `GROQ_MODEL` | `llama-3.1-8b-instant` | Groq LLM model identifier |
| `MIN_EQUIPMENT_WATTS_PER_AREA` | `6.0 W/m²` | Minimum safe equipment power density |
| `MAX_EQUIPMENT_WATTS_PER_AREA` | `10.0 W/m²` | Maximum equipment power density |
| `MIN_LIGHTING_WATTS_PER_AREA` | `6.0 W/m²` | Minimum safe lighting power density |
| `MAX_LIGHTING_WATTS_PER_AREA` | `9.0 W/m²` | Maximum lighting power density |
| `COMFORT_MIN_C` | `21.0°C` | Lower thermal comfort bound |
| `COMFORT_MAX_C` | `24.0°C` | Upper thermal comfort bound |

---

## 🚀 Running the Project

### Option A: Full Web Application (FastAPI + React Dashboard)

```bash
# Terminal 1: Start FastAPI Backend
python3 -m uvicorn api:app --host 0.0.0.0 --port 8000 --reload

# Terminal 2: Start React Frontend Dashboard
cd frontend
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser to view the interactive dashboard and trigger optimization runs.

### Option B: Standalone CLI Loop

```bash
python eco_loop.py
```

---

## 📊 Example Optimization Loop

```json
{
  "iteration": 9,
  "action_source": "llm_generated",
  "llm_reasoning": "Priority 5 (Exploration Step Down) matched because current energy is at global best and equipment is not at minimum limit.",
  "action": {
    "equipment_watts_per_area": 8.5,
    "lighting_watts_per_area": 6.0
  },
  "metrics": {
    "total_electricity_kwh": 23780.8548,
    "zone_temp_avg_c": 21.69,
    "comfort_status": "ok"
  },
  "percent_savings": 42.65,
  "global_best_state": {
    "best_kwh": 23780.8548,
    "is_global_best": true
  }
}
```

---

## 📈 Empirical Results

| Metric | Baseline | Optimized (Iteration 9) | Improvement |
| :--- | :---: | :---: | :---: |
| **Total Building Electricity (kWh)** | 41,469.75 kWh | **23,780.85 kWh** | **-42.65%** |
| **Equipment Power Density** | 10.0 W/m² | 8.5 W/m² | -15.0% |
| **Lighting Power Density** | 15.0 W/m² | 6.0 W/m² | -60.0% |
| **Average Zone Temperature** | 21.92°C | 21.69°C | **100% Comfort Compliant (21–24°C)** |
| **Optimization Trajectory Regressions** | N/A | **0 Regressions** | Monotonic Convergence |

---

## 🙏 Acknowledgements & Credits

- **EnergyPlus MCP Server**: Built upon the open-source [EnergyPlus-MCP Server](https://github.com/LBNL-ETA/EnergyPlus-MCP) developed by **Lawrence Berkeley National Laboratory (LBNL-ETA)**, providing 35 standardized Model Context Protocol (MCP) tools for interacting with EnergyPlus thermal simulation models.

---

## 📜 License

This project is licensed under the MIT License — see the [License.txt](License.txt) file for details.

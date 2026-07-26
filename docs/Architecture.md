# EcoLoop AI — System Architecture Document

## 1. Executive Summary

EcoLoop AI is an autonomous building energy optimization system. It operates an EnergyPlus thermal simulation model in a closed loop, using an open-source Large Language Model (served via Groq) to evaluate performance and adjust equipment and lighting load parameters while strictly enforcing thermal comfort boundaries (21–24°C) and realistic occupied-office operating limits.

---

## 2. System Topology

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

## 3. Core Component Responsibilities & Architecture Design

### 3.1 Extract Metrics (Exact-Filename Matching)
Parses the simulation's `Meter.csv` output to calculate total electricity consumption in kWh (`total_electricity_kwh`) and `Variable.csv` to compute average zone mean air temperature (`zone_temp_avg_c`).
- **Exact Filename Matching**: EnergyPlus generates `<stem>Table.csv` summary reports alongside `<stem>.csv` time-series data. Metric extraction constructs exact paths (`f"{idf_stem}Meter.csv"` and `f"{idf_stem}.csv"`) to guarantee reliable parsing across iteration runs.

### 3.2 Unconditional Closed-Loop Decision Engine
The optimization loop calls the LLM **unconditionally every iteration**.
- **Removal of Execution Gating**: The `significant_change_detector()` no longer gates LLM execution or freezes action vectors. The LLM performs active closed-loop reasoning on every step.
- **Detector Retained for Analytics**: `significant_change_detector()` remains in the codebase purely for step-wise analytics logging.

### 3.3 Multi-Variable Control Vector
The controller optimizes two internal gain parameters simultaneously:
1. **Equipment Power Density (`equipment_watts_per_area`)**: Allowed range = `6.0` to `10.0` W/m².
2. **Lighting Power Density (`lighting_watts_per_area`)**: Allowed range = `6.0` to `9.0` W/m².

Both control variables impact direct electricity consumption and internal thermal heat gains. Lowering both internal loads reduces zone heat gains, producing compounding secondary cooling savings in HVAC fans and chillers.

### 3.4 Python Precomputed State & Global Best Memory
Before invoking the Groq LLM API, Python precomputes helper metrics and state context so the LLM never has to guess boundary conditions:
- **Operating Limit Flags**: `equipment_at_min`, `equipment_at_max`, `lighting_at_min`, `lighting_at_max` (calculated using $\epsilon = 0.05\text{ W/m}^2$).
- **Global Best State Context (Long-Term Memory)**:
  - `best_kwh`: Minimum energy achieved across all completed iterations.
  - `best_action`: Control vector (`equipment_watts_per_area`, `lighting_watts_per_area`) that achieved `best_kwh`.
  - `delta_from_best_kwh`: Current kWh minus `best_kwh`.
  - `is_global_best`: Boolean flag indicating if current state matches the historical optimum.
  - `iterations_since_best`: Step distance since the global optimum was discovered.
- **Non-Prescriptive Guidance**: The LLM prompt presents long-term memory context without hardcoded overrides (`if worse: revert`), allowing the LLM to balance exploration vs. exploitation autonomously.

### 3.5 Safety & Thermal Comfort Gate
Evaluates proposed control actions before IDF application:
- **Occupied-Office Safety Bounds**:
  - Equipment Power Density: `6.0` – `10.0` W/m²
  - Lighting Power Density: `6.0` – `9.0` W/m²
- **Thermal Comfort Band**: Target average zone temperature within `21.0`–`24.0` °C.
- **Clamp-Only Enforcement**: The safety layer acts strictly as a hard boundary guard (`max(min_val, min(max_val, req_val))`). It does not choose optimization direction, modify step sizes, or override LLM decisions except to enforce safe operating limits.

### 3.6 EnergyPlus MCP Server Integration
Communicates over stdio JSON-RPC transport with the Docker container hosting `energyplus-mcp-dev`.
- **Sequential MCP Tool Calls**: Multi-variable modifications are applied in sequence using `modify_electric_equipment` and `modify_lights`.
- **In-Place IDF Overwrites**: Arguments explicitly pass `"output_path": "sample_files/5ZoneAirCooled_working.idf"` to ensure modified IDF parameters persist directly into the file being simulated.

---

## 4. Pristine Baseline Reset & Version Tracking

To guarantee mathematical integrity and eliminate leftover state leakage between sessions:
1. **Pristine Master Reset**:
   - At the beginning of `run_full_simulation_loop`, `copy_file` unconditionally copies `sample_files/5ZoneAirCooled.idf` (stock master) to `sample_files/5ZoneAirCooled_working.idf`.
2. **Hard Baseline Integrity Assertion**:
   - Python executes a hard regex/checksum assertion confirming `Watts_per_Floor_Area == 10.0` in the newly copied working file before running the baseline simulation. If stock state is missing, execution immediately halts.
3. **Versioned Artifact Preservation**:
   - Saves `5ZoneAirCooled_baseline.idf` and `5ZoneAirCooled_iteration_N.idf` in `idf_versions/` for complete auditability.

---

## 5. Per-Iteration Data Contract

Every loop iteration records data matching the following JSON schema:

```json
{
  "iteration": 7,
  "timestamp": "2026-07-26T13:40:04Z",
  "significant_change_detected": true,
  "action_source": "llm_generated",
  "llm_reasoning": "The current operating point is the global best, and both equipment and lighting are at their minimum operating limits, so we will hold their values.",
  "raw_llm_proposal": {
    "equipment_watts_per_area": 6.0,
    "lighting_watts_per_area": 6.0,
    "watts_per_area": 6.0
  },
  "action": {
    "equipment_watts_per_area": 6.0,
    "lighting_watts_per_area": 6.0,
    "watts_per_area": 6.0
  },
  "previous_action": {
    "equipment_watts_per_area": 6.0,
    "lighting_watts_per_area": 6.0,
    "watts_per_area": 6.0
  },
  "safety_check": {
    "requested_action": { "equipment_watts_per_area": 6.0, "lighting_watts_per_area": 6.0, "watts_per_area": 6.0 },
    "final_action": { "equipment_watts_per_area": 6.0, "lighting_watts_per_area": 6.0, "watts_per_area": 6.0 },
    "passed": true,
    "clamped": false,
    "comfort_status": "ok"
  },
  "metrics": {
    "total_electricity_kwh": 20312.2179,
    "num_timesteps": 12,
    "zone_temp_avg_c": 21.63,
    "comfort_status": "ok"
  },
  "baseline_kwh": 41469.7494,
  "percent_savings": 51.02,
  "percent_improvement": 0.0,
  "energy_improved": false,
  "operating_limit_status": {
    "equipment_at_min": true,
    "equipment_at_max": false,
    "lighting_at_min": true,
    "lighting_at_max": false
  },
  "global_best_state": {
    "best_kwh": 20312.2179,
    "best_action": {
      "equipment_watts_per_area": 6.0,
      "lighting_watts_per_area": 6.0,
      "watts_per_area": 6.0
    },
    "best_iteration": 7,
    "delta_from_best_kwh": 0.0,
    "is_global_best": true,
    "iterations_since_best": 0
  },
  "equipment_action": "hold",
  "lighting_action": "hold"
}
```

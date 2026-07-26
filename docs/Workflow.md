# EcoLoop AI — System Workflow & Iteration State Machine

## Overview
The EcoLoop AI workflow operates as an autonomous, closed-loop feedback control cycle. Each iteration transforms raw energy simulation outputs into precalculated Python metrics, evaluates priority rules via Groq LLM, passes through physical safety clamping, and modifies the building simulation model via MCP.

---

## Step-by-Step Iteration Lifecycle

```text
  [1. Reset & Baseline Sim]
             │
             ▼
  [2. Python Precompute State]
     - Electricity kWh & Zone Temp
     - Limit Flags (at_min, at_max)
     - Global Best Memory Tracking
             │
             ▼
  [3. Groq LLM Decision Tree]
     - Evaluate Priority Rules 1 -> 5
     - Output JSON Control Vector
             │
             ▼
  [4. Hard Safety Gate]
     - Physical Bounds Clamping
             │
             ▼
  [5. MCP Tool Execution]
     - modify_electric_equipment
     - modify_lights
             │
             ▼
  [6. EnergyPlus Simulation Run]
             │
             ▼
  [7. Stream Telemetry to Frontend]
```

---

## State Transition Rules

1. **State: `baseline` (Iteration 0)**
   - IDF reset to pristine defaults (Equipment = 10.0 W/m², Lighting = 15.0 W/m² / 7,500 W total).
   - Establishes initial reference energy `baseline_kwh`.

2. **State: `exploration` (Priority 5 Active)**
   - Triggered when `is_global_best = True` AND control variables `at_min = False`.
   - Action: Step down Equipment or Lighting power density toward 6.0 W/m².

3. **State: `exploitation` (Priority 3 Active)**
   - Triggered when `is_global_best = True` AND both Equipment and Lighting `at_min = True`.
   - Action: Maintain `hold` on all variables to exploit the global optimum.

4. **State: `reversion` (Priority 4 Active)**
   - Triggered when `is_global_best = False` (energy regressed above best known state).
   - Action: Revert control vector back toward `best_action`.

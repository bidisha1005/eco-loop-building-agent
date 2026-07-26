"""
agent_core.py — EcoLoop AI core agent logic
=============================================

Pure, reusable functions implementing the chosen architecture:

    EnergyPlus
        |
        v
    Extract Metrics
        |
        v
    Python Precompute Shared Building State, Operating Limits & Global Best State
        |
        v
    Groq LLM (Every Iteration)
        |
        v
    Safety / Comfort Check (Hard Clamping)
        |
        v
    Apply MCP Modifications (Equipment + Lighting)
        |
        v
    Run Next Simulation
"""

import json
import os
import re
import shutil
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

import pandas as pd
import requests

# ---------------------------------------------------------------------------
# Config — shared constants
# ---------------------------------------------------------------------------
REPO_PATH = str(Path(__file__).resolve().parent)
IDF_PATH = "sample_files/5ZoneAirCooled.idf"
WEATHER_PATH = "sample_files/USA_CA_San.Francisco.Intl.AP.724940_TMY3.epw"
IDF_VERSIONS_DIR = Path(REPO_PATH) / "idf_versions"

GROQ_API_KEY = os.environ.get("GROQ_API_KEY")
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_MODEL = "llama-3.1-8b-instant"

# Significant Change Detector — retained for analytics/logging threshold
MIN_IMPROVEMENT_PCT = 1.0

# Realistic Occupied-Office Safety / Operating Bounds
MIN_EQUIPMENT_WATTS_PER_AREA = 6.0
MAX_EQUIPMENT_WATTS_PER_AREA = 10.0

MIN_LIGHTING_WATTS_PER_AREA = 6.0
MAX_LIGHTING_WATTS_PER_AREA = 9.0

COMFORT_MIN_C = 21.0
COMFORT_MAX_C = 24.0

EPSILON = 0.05

if not GROQ_API_KEY:
    raise RuntimeError(
        "GROQ_API_KEY not set. Run: export GROQ_API_KEY='your-key-here' "
        "(get one free at https://console.groq.com/keys)"
    )


# ---------------------------------------------------------------------------
# 1. Extract Metrics
# ---------------------------------------------------------------------------
def extract_metrics(sim_result, idf_path: str = IDF_PATH, repo_path: str = REPO_PATH) -> dict:
    """
    Parses output_directory from MCP tool result and extracts exact time-series CSVs.
    """
    raw_text = sim_result.content[0].text if sim_result.content else ""

    match = re.search(r'"output_directory":\s*"([^"]+)"', raw_text)
    if not match:
        return {"error": "could not find output_directory in tool result", "raw": raw_text[:300]}

    container_dir = match.group(1)
    host_dir = container_dir.replace(
        "/workspace/energyplus-mcp-server", str(Path(repo_path) / "energyplus-mcp-server")
    )

    result: dict[str, Any] = {"output_directory": host_dir}
    idf_stem = Path(idf_path).stem

    # --- Energy (Meter CSV) ---
    meter_file = Path(host_dir) / f"{idf_stem}Meter.csv"
    if not meter_file.exists():
        result["error"] = f"expected Meter CSV not found: {meter_file}"
        return result

    df_meter = pd.read_csv(meter_file)
    candidates = ["Electricity:Facility", "Cooling:Electricity", "Electricity:HVAC"]
    energy_cols = [c for c in df_meter.columns if any(name in c for name in candidates)]
    if not energy_cols:
        result["error"] = "no relevant electricity meter column found"
        result["columns"] = list(df_meter.columns)
        return result

    total_joules = df_meter[energy_cols[0]].sum()
    result["total_electricity_kwh"] = round(total_joules / 3.6e6, 4)
    result["num_timesteps"] = len(df_meter)

    # --- Zone temperature (Variable CSV) ---
    variable_file = Path(host_dir) / f"{idf_stem}.csv"
    zone_temp_avg = None
    if variable_file.exists():
        try:
            df_var = pd.read_csv(variable_file)
            temp_cols = [c for c in df_var.columns if "Zone Mean Air Temperature" in c]
            if temp_cols:
                zone_temp_avg = round(df_var[temp_cols].mean().mean(), 2)
        except Exception:
            pass

    result["zone_temp_avg_c"] = zone_temp_avg
    return result


# ---------------------------------------------------------------------------
# 2. Significant Change Detector (Analytics / Logging helper)
# ---------------------------------------------------------------------------
def significant_change_detector(
    current_metrics: dict,
    previous_metrics: Optional[dict],
) -> bool:
    """
    Evaluates step-wise gain for analytics/logging purposes.
    """
    if previous_metrics is None:
        return True

    if previous_metrics.get("comfort_status") == "warning":
        return True

    prev_kwh = previous_metrics.get("total_electricity_kwh")
    curr_kwh = current_metrics.get("total_electricity_kwh")
    if prev_kwh and curr_kwh:
        improvement_pct = (prev_kwh - curr_kwh) / prev_kwh * 100
        return improvement_pct > MIN_IMPROVEMENT_PCT

    return True


# ---------------------------------------------------------------------------
# 3. Groq LLM Reasoning (Every Iteration) with Global Best State Context
# ---------------------------------------------------------------------------
def ask_llm_for_action(
    current_metrics: dict,
    previous_metrics: Optional[dict],
    previous_action: Optional[dict],
    baseline_kwh: Optional[float],
    best_state: Optional[dict],
    iteration: int,
) -> dict:
    """
    Sends precomputed Python metrics, operating limit flags, and Global Best State context to Groq LLM every iteration.
    Decides direction (decrease, hold, increase) and target magnitude for control variables.
    """
    system_prompt = (
        "You are an autonomous building energy management agent optimizing a 5-zone commercial office building. "
        f"Your objective is to reduce total building electricity while maintaining occupant thermal comfort within {COMFORT_MIN_C}–{COMFORT_MAX_C}°C. "
        "You MUST respond with ONLY a single valid JSON object containing your reasoning and proposed control vector."
    )

    curr_kwh = current_metrics.get("total_electricity_kwh", 0.0)
    zone_temp = current_metrics.get("zone_temp_avg_c", "unknown")
    comfort_status = current_metrics.get("comfort_status", "ok")

    curr_eq = float(previous_action.get("equipment_watts_per_area", 10.0)) if previous_action else 10.0
    curr_lt = float(previous_action.get("lighting_watts_per_area", 9.0)) if previous_action else 9.0

    # Precalculate operating limit boolean flags in Python
    eq_at_min = bool(abs(curr_eq - MIN_EQUIPMENT_WATTS_PER_AREA) <= EPSILON or curr_eq <= MIN_EQUIPMENT_WATTS_PER_AREA)
    eq_at_max = bool(abs(curr_eq - MAX_EQUIPMENT_WATTS_PER_AREA) <= EPSILON or curr_eq >= MAX_EQUIPMENT_WATTS_PER_AREA)

    lt_at_min = bool(abs(curr_lt - MIN_LIGHTING_WATTS_PER_AREA) <= EPSILON or curr_lt <= MIN_LIGHTING_WATTS_PER_AREA)
    lt_at_max = bool(abs(curr_lt - MAX_LIGHTING_WATTS_PER_AREA) <= EPSILON or curr_lt >= MAX_LIGHTING_WATTS_PER_AREA)

    # Precalculate Global Best State Helper Metrics
    best_kwh = best_state.get("best_kwh", baseline_kwh) if best_state else baseline_kwh
    best_action = best_state.get("best_action") if best_state else None
    best_iteration = best_state.get("best_iteration", 0) if best_state else 0
    delta_from_best_kwh = round(curr_kwh - best_kwh, 2) if (curr_kwh and best_kwh) else 0.0
    is_global_best = bool(abs(curr_kwh - best_kwh) <= 1.0 or curr_kwh <= best_kwh) if (curr_kwh and best_kwh) else True
    iterations_since_best = iteration - best_iteration if best_iteration else 0

    best_eq = float(best_action.get("equipment_watts_per_area", 10.0)) if best_action else 10.0
    best_lt = float(best_action.get("lighting_watts_per_area", 9.0)) if best_action else 9.0

    if previous_action is None or previous_metrics is None:
        context_block = (
            f"Iteration #{iteration} (Initial Exploration Step after Baseline):\n"
            f"- Baseline Electricity: {baseline_kwh} kWh\n"
            f"- Current Energy Result: {curr_kwh} kWh\n"
            f"- Current Zone Temperature: {zone_temp}°C (Status: {comfort_status})\n"
            f"- Current State: Equipment = {curr_eq} W/m² (at_min: {eq_at_min}, at_max: {eq_at_max}), Lighting = {curr_lt} W/m² (at_min: {lt_at_min}, at_max: {lt_at_max})\n"
            "- Previous Action: None (Initial state)"
        )
    else:
        prev_kwh = previous_metrics.get("total_electricity_kwh", curr_kwh)
        pct_improvement = round((prev_kwh - curr_kwh) / prev_kwh * 100, 2) if prev_kwh else 0.0
        energy_improved = bool(curr_kwh < prev_kwh)
        cum_savings = round((baseline_kwh - curr_kwh) / baseline_kwh * 100, 2) if baseline_kwh else 0.0

        context_block = f"""Iteration #{iteration} Closed-Loop Feedback Metrics (Precalculated in Python):
- Previous Action Taken:
  * Equipment Power Density: {curr_eq} W/m² [Operating Limit Status -> at_min: {eq_at_min}, at_max: {eq_at_max}]
  * Lighting Power Density: {curr_lt} W/m² [Operating Limit Status -> at_min: {lt_at_min}, at_max: {lt_at_max}]
- Previous Energy Result: {prev_kwh} kWh
- Current Energy Result: {curr_kwh} kWh
- Step-wise Percent Improvement: {pct_improvement}%
- Energy Improved: {energy_improved}
- Baseline Reference Energy: {baseline_kwh} kWh
- Cumulative Savings vs Baseline: {cum_savings}%
- Current Zone Temperature: {zone_temp}°C
- Thermal Comfort Status: {comfort_status} (Comfort Band: {COMFORT_MIN_C}–{COMFORT_MAX_C}°C)

### Global Best State Context (Long-Term Memory):
- Best Energy Achieved So Far: {best_kwh} kWh (Achieved at Iteration #{best_iteration})
- Best Control Vector So Far: Equipment = {best_eq} W/m², Lighting = {best_lt} W/m²
- Current Energy vs Best Energy: +{delta_from_best_kwh} kWh (is_global_best: {is_global_best})
- Iterations Since Best Discovered: {iterations_since_best}"""

    user_prompt = f"""{context_block}

### Hard Operating Constraints (Occupied Office Standards):
1. Equipment Power Density: Allowed Range = {MIN_EQUIPMENT_WATTS_PER_AREA} – {MAX_EQUIPMENT_WATTS_PER_AREA} W/m²
2. Lighting Power Density: Allowed Range = {MIN_LIGHTING_WATTS_PER_AREA} – {MAX_LIGHTING_WATTS_PER_AREA} W/m²
3. Cooling Setpoint Band: {COMFORT_MIN_C} – {COMFORT_MAX_C}°C

### DECISION PROCEDURE (STRICT EVALUATION IN ORDER — STOP AT FIRST MATCH PER VARIABLE):
Evaluate the rules sequentially from Priority 1 to Priority 5. For each control variable, as soon as a Priority condition matches, execute that action and DO NOT evaluate lower priorities.

Priority 1 (Hard Limit Hold — Equipment at Minimum):
  IF Equipment is ALREADY at minimum (at_min = True for Equipment):
  -> equipment_action MUST be "hold" and equipment_watts_per_area MUST be {MIN_EQUIPMENT_WATTS_PER_AREA}.

Priority 2 (Hard Limit Hold — Lighting at Minimum):
  IF Lighting is ALREADY at minimum (at_min = True for Lighting):
  -> lighting_action MUST be "hold" and lighting_watts_per_area MUST be {MIN_LIGHTING_WATTS_PER_AREA}.

Priority 3 (Exploitation Hold — Global Optimum Reached):
  IF current energy is at your best state (is_global_best = True) AND BOTH equipment_at_min = True AND lighting_at_min = True:
  -> EXPLOIT this optimal state by holding steady (equipment_action = "hold", equipment_watts_per_area = {best_eq}, lighting_action = "hold", lighting_watts_per_area = {best_lt}).

Priority 4 (Revert Worse Move — Energy Regression):
  IF current energy is worse than global best (is_global_best = False):
  -> REVERT directly toward the global best control vector (Equipment = {best_eq} W/m², Lighting = {best_lt} W/m²). Set action to "hold" or "increase"/"decrease" as needed to restore best vector values.

Priority 5 (Exploration Step Down):
  IF current energy is at your best state (is_global_best = True) AND a variable is NOT at minimum limit (at_min = False):
  -> DECREASE that variable toward its minimum allowed limit ({MIN_EQUIPMENT_WATTS_PER_AREA} Equipment / {MIN_LIGHTING_WATTS_PER_AREA} Lighting) to explore further savings.

### STRICT REASONING & VALUE CONSISTENCY RULES:
- If action is "hold": proposed value MUST equal current value.
- If action is "decrease": proposed value MUST be strictly smaller than current value and >= minimum limit.
- If action is "increase": proposed value MUST be strictly larger than current value and <= maximum limit.
- NEVER output a higher numerical value when action is "decrease" or "hold".

Respond with ONLY a JSON object matching this exact schema:
{{
  "reasoning": "<Concise reasoning explicitly stating which Priority rule was matched>",
  "equipment_action": "decrease" | "hold" | "increase",
  "lighting_action": "decrease" | "hold" | "increase",
  "equipment_watts_per_area": <float between {MIN_EQUIPMENT_WATTS_PER_AREA} and {MAX_EQUIPMENT_WATTS_PER_AREA}>,
  "lighting_watts_per_area": <float between {MIN_LIGHTING_WATTS_PER_AREA} and {MAX_LIGHTING_WATTS_PER_AREA}>
}}"""

    resp = requests.post(
        GROQ_URL,
        headers={
            "Authorization": f"Bearer {GROQ_API_KEY}",
            "Content-Type": "application/json",
        },
        json={
            "model": GROQ_MODEL,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            "temperature": 0.2,
            "response_format": {"type": "json_object"},
        },
        timeout=60,
    )
    resp.raise_for_status()
    raw_text = resp.json()["choices"][0]["message"]["content"]

    match = re.search(r"\{.*\}", raw_text, re.DOTALL)
    if not match:
        raise ValueError(f"LLM did not return parseable JSON:\n{raw_text}")
    return json.loads(match.group(0))


# ---------------------------------------------------------------------------
# 4. Safety / Comfort Gate (Hard Clamping Only)
# ---------------------------------------------------------------------------
def safety_comfort_check(proposed_action: dict, previous_metrics: Optional[dict]) -> dict:
    """
    Hard safety boundary enforcement. Clamps values strictly to realistic occupied-office limits.
    Equipment: [6.0, 10.0] W/m² | Lighting: [6.0, 9.0] W/m²
    Does NOT override optimization direction or perform hill climbing.
    """
    req_eq = float(proposed_action.get("equipment_watts_per_area", proposed_action.get("watts_per_area", 8.0)))
    req_lt = float(proposed_action.get("lighting_watts_per_area", 7.5))

    clamp_eq = max(MIN_EQUIPMENT_WATTS_PER_AREA, min(MAX_EQUIPMENT_WATTS_PER_AREA, req_eq))
    clamp_lt = max(MIN_LIGHTING_WATTS_PER_AREA, min(MAX_LIGHTING_WATTS_PER_AREA, req_lt))

    was_clamped = (abs(clamp_eq - req_eq) > 1e-3) or (abs(clamp_lt - req_lt) > 1e-3)

    comfort_status = "ok"
    comfort_warning_reason = None
    if previous_metrics is not None:
        prev_temp = previous_metrics.get("zone_temp_avg_c")
        if prev_temp is not None and not (COMFORT_MIN_C <= prev_temp <= COMFORT_MAX_C):
            comfort_status = "warning"
            comfort_warning_reason = (
                f"Previous zone temperature ({prev_temp}°C) was outside comfort band ({COMFORT_MIN_C}-{COMFORT_MAX_C}°C)."
            )

    return {
        "requested_action": {
            "equipment_watts_per_area": round(req_eq, 2),
            "lighting_watts_per_area": round(req_lt, 2),
            "watts_per_area": round(req_eq, 2),
        },
        "final_action": {
            "equipment_watts_per_area": round(clamp_eq, 2),
            "lighting_watts_per_area": round(clamp_lt, 2),
            "watts_per_area": round(clamp_eq, 2),
        },
        "passed": True,
        "clamped": was_clamped,
        "comfort_status": comfort_status,
        "comfort_warning_reason": comfort_warning_reason,
    }


# ---------------------------------------------------------------------------
# 5. Apply Modifications (ElectricEquipment + Lights MCP Tools)
# ---------------------------------------------------------------------------
async def apply_modification(
    session,
    idf_path: str,
    equipment_watts_per_area: float,
    lighting_watts_per_area: float,
) -> str:
    """
    Applies multi-variable changes using modify_electric_equipment and modify_lights MCP tools.
    """
    eq_res = await session.call_tool(
        "modify_electric_equipment",
        arguments={
            "idf_path": idf_path,
            "modifications": [
                {
                    "target": "all",
                    "field_updates": {
                        "Design_Level_Calculation_Method": "Watts/Area",
                        "Watts_per_Floor_Area": equipment_watts_per_area,
                    },
                }
            ],
            "output_path": idf_path,
        },
    )

    lt_res = await session.call_tool(
        "modify_lights",
        arguments={
            "idf_path": idf_path,
            "modifications": [
                {
                    "target": "all",
                    "field_updates": {
                        "Design_Level_Calculation_Method": "Watts/Area",
                        "Watts_per_Floor_Area": lighting_watts_per_area,
                    },
                }
            ],
            "output_path": idf_path,
        },
    )

    eq_text = eq_res.content[0].text if eq_res.content else ""
    lt_text = lt_res.content[0].text if lt_res.content else ""
    return f"Equipment: {eq_text[:150]} | Lights: {lt_text[:150]}"


async def run_simulation(session, idf_path: str, weather_path: str):
    """Thin wrapper around run_energyplus_simulation MCP tool call."""
    return await session.call_tool(
        "run_energyplus_simulation",
        arguments={
            "idf_path": idf_path,
            "weather_file": weather_path,
            "annual": False,
        },
    )


# ---------------------------------------------------------------------------
# 6. Save IDF Version Snapshot
# ---------------------------------------------------------------------------
def save_idf_version(idf_path: str, iteration, repo_path: str = REPO_PATH) -> str:
    """
    Saves iteration IDF snapshot to idf_versions/.
    """
    IDF_VERSIONS_DIR.mkdir(exist_ok=True)
    src = Path(repo_path) / "energyplus-mcp-server" / idf_path
    label = "baseline" if iteration == "baseline" else f"iteration_{iteration}"
    dest = IDF_VERSIONS_DIR / f"5ZoneAirCooled_{label}.idf"
    if src.exists():
        shutil.copy2(src, dest)
    return str(dest)


# ---------------------------------------------------------------------------
# 7. Full Loop Orchestration — Closed-Loop LLM Execution Every Iteration
# ---------------------------------------------------------------------------
async def run_full_simulation_loop(
    session,
    num_iterations: int = 5,
    idf_path: str = IDF_PATH,
    weather_path: str = WEATHER_PATH,
    on_iteration=None,
) -> list:
    """
    Orchestrates baseline run and num_iterations closed-loop LLM control steps.
    Calls LLM every iteration unconditionally with realistic office bounds and Global Best State context.
    """
    # 1. Refresh working IDF from pristine stock IDF
    copy_src = "sample_files/5ZoneAirCooled.idf"
    copy_dst = "sample_files/5ZoneAirCooled_working.idf"
    print(f"[BASELINE RESET] Resetting working IDF from pristine master: '{copy_src}' -> '{copy_dst}'")
    await session.call_tool(
        "copy_file",
        arguments={
            "source_path": copy_src,
            "target_path": copy_dst,
            "overwrite": True,
        },
    )

    # 2. Hard Assertion check on stock baseline values
    dst_file = Path(REPO_PATH) / "energyplus-mcp-server" / copy_dst
    if dst_file.exists():
        import hashlib, re
        dst_bytes = dst_file.read_bytes()
        dst_text = dst_bytes.decode("utf-8", errors="ignore")
        dst_watts = [float(w) for w in re.findall(r"(\d+(?:\.\d+)?),\s*!-\s*Watts per Floor Area", dst_text)]
        if not dst_watts or any(abs(w - 10.0) > 1e-3 for w in dst_watts):
            raise RuntimeError(
                f"CRITICAL BUG: Baseline reset failed! Working IDF Watts/Area is {dst_watts}, expected 10.0."
            )

    target_idf = copy_dst
    records = []

    # --- Baseline Simulation ---
    baseline_sim = await run_simulation(session, target_idf, weather_path)
    baseline_metrics = extract_metrics(baseline_sim, idf_path=target_idf)
    baseline_temp = baseline_metrics.get("zone_temp_avg_c")
    baseline_metrics["comfort_status"] = (
        "ok" if baseline_temp is None or COMFORT_MIN_C <= baseline_temp <= COMFORT_MAX_C else "warning"
    )
    baseline_kwh = baseline_metrics.get("total_electricity_kwh")
    save_idf_version(target_idf, "baseline")

    baseline_record = {
        "iteration": 0,
        "timestamp": datetime.now().isoformat(),
        "significant_change_detected": None,
        "action_source": "baseline",
        "llm_reasoning": "Unmodified baseline run — stock office defaults (Equipment = 10.0 W/m², Lighting = 15.0 W/m² (7,500 W total)).",
        "action": None,
        "raw_llm_proposal": None,
        "previous_action": None,
        "safety_check": None,
        "metrics": baseline_metrics,
        "baseline_kwh": baseline_kwh,
        "percent_savings": 0.0,
        "operating_limit_status": {
            "equipment_at_min": False,
            "equipment_at_max": True,
            "lighting_at_min": False,
            "lighting_at_max": True,
        },
        "global_best_state": {
            "best_kwh": baseline_kwh,
            "best_action": None,
            "best_iteration": 0,
            "delta_from_best_kwh": 0.0,
            "is_global_best": True,
            "iterations_since_best": 0,
        },
        "equipment_action": "hold",
        "lighting_action": "hold",
    }
    records.append(baseline_record)
    if on_iteration:
        await on_iteration(baseline_record)

    metrics_history = [baseline_metrics]
    action_history = [None]

    for i in range(1, num_iterations + 1):
        current_metrics = metrics_history[-1]
        prior_metrics = metrics_history[-2] if len(metrics_history) >= 2 else None
        previous_action = action_history[-1]

        curr_eq = float(previous_action.get("equipment_watts_per_area", 10.0)) if previous_action else 10.0
        curr_lt = float(previous_action.get("lighting_watts_per_area", 9.0)) if previous_action else 9.0

        # Operating limit status booleans
        eq_at_min = bool(abs(curr_eq - MIN_EQUIPMENT_WATTS_PER_AREA) <= EPSILON or curr_eq <= MIN_EQUIPMENT_WATTS_PER_AREA)
        eq_at_max = bool(abs(curr_eq - MAX_EQUIPMENT_WATTS_PER_AREA) <= EPSILON or curr_eq >= MAX_EQUIPMENT_WATTS_PER_AREA)
        lt_at_min = bool(abs(curr_lt - MIN_LIGHTING_WATTS_PER_AREA) <= EPSILON or curr_lt <= MIN_LIGHTING_WATTS_PER_AREA)
        lt_at_max = bool(abs(curr_lt - MAX_LIGHTING_WATTS_PER_AREA) <= EPSILON or curr_lt >= MAX_LIGHTING_WATTS_PER_AREA)

        # Precalculate Global Best State across completed records so far (PRE-SIMULATION CONTEXT FOR LLM PROMPT)
        valid_records = [r for r in records if r.get("metrics") and r.get("metrics").get("total_electricity_kwh")]
        if valid_records:
            best_record = min(valid_records, key=lambda r: r["metrics"]["total_electricity_kwh"])
            best_kwh = best_record["metrics"]["total_electricity_kwh"]
            best_action = best_record.get("action")
            best_iteration = best_record.get("iteration")
        else:
            best_record = None
            best_kwh = baseline_kwh
            best_action = None
            best_iteration = 0

        curr_kwh = current_metrics.get("total_electricity_kwh", 0.0)
        delta_from_best = round(curr_kwh - best_kwh, 2) if (curr_kwh and best_kwh) else 0.0
        is_global_best = bool(abs(curr_kwh - best_kwh) <= 1.0 or curr_kwh <= best_kwh) if (curr_kwh and best_kwh) else True
        iter_since_best = i - best_iteration if best_iteration else 0

        best_state_info = {
            "best_kwh": best_kwh,
            "best_action": best_action,
            "best_iteration": best_iteration,
            "delta_from_best_kwh": delta_from_best,
            "is_global_best": is_global_best,
            "iterations_since_best": iter_since_best,
        }

        # Analytics change detector
        sig_change = significant_change_detector(current_metrics, prior_metrics)

        # CLOSED-LOOP LLM REASONING EVERY ITERATION
        llm_output = ask_llm_for_action(
            current_metrics=current_metrics,
            previous_metrics=prior_metrics,
            previous_action=previous_action,
            baseline_kwh=baseline_kwh,
            best_state=best_state_info,
            iteration=i,
        )

        proposed_eq = float(llm_output.get("equipment_watts_per_area", 8.0))
        proposed_lt = float(llm_output.get("lighting_watts_per_area", 7.5))
        llm_reasoning = llm_output.get("reasoning", "")
        eq_act = llm_output.get("equipment_action", "decrease")
        lt_act = llm_output.get("lighting_action", "decrease")

        proposed_action = {
            "equipment_watts_per_area": proposed_eq,
            "lighting_watts_per_area": proposed_lt,
            "watts_per_area": proposed_eq,
        }
        action_source = "llm_generated"

        # Safety Gate: Hard bounds clamping
        safety_report = safety_comfort_check(proposed_action, current_metrics)
        final_action = safety_report["final_action"]

        # Apply multi-variable modifications
        modify_response = await apply_modification(
            session=session,
            idf_path=target_idf,
            equipment_watts_per_area=final_action["equipment_watts_per_area"],
            lighting_watts_per_area=final_action["lighting_watts_per_area"],
        )

        # Run EnergyPlus Simulation
        sim_result = await run_simulation(session, target_idf, weather_path)
        new_metrics = extract_metrics(sim_result, idf_path=target_idf)
        new_metrics["comfort_status"] = safety_report["comfort_status"]

        save_idf_version(target_idf, i)

        percent_savings = 0.0
        new_kwh = new_metrics.get("total_electricity_kwh")
        if baseline_kwh and new_kwh:
            percent_savings = round((baseline_kwh - new_kwh) / baseline_kwh * 100, 2)

        prev_kwh = current_metrics.get("total_electricity_kwh")
        pct_improvement = round((prev_kwh - new_kwh) / prev_kwh * 100, 2) if prev_kwh and new_kwh else 0.0
        energy_improved = bool(new_kwh < prev_kwh) if prev_kwh and new_kwh else False

        # POST-SIMULATION RE-CALCULATION OF GLOBAL BEST STATE FOR RECORD ACCURACY
        temp_record = {"iteration": i, "metrics": new_metrics, "action": final_action}
        all_completed = records + [temp_record]
        post_valid = [r for r in all_completed if r.get("metrics") and r.get("metrics").get("total_electricity_kwh")]
        post_best_rec = min(post_valid, key=lambda r: r["metrics"]["total_electricity_kwh"])
        post_best_kwh = post_best_rec["metrics"]["total_electricity_kwh"]
        post_best_act = post_best_rec.get("action")
        post_best_iter = post_best_rec.get("iteration")
        
        post_delta = round(new_kwh - post_best_kwh, 2) if (new_kwh and post_best_kwh) else 0.0
        post_is_best = bool(abs(new_kwh - post_best_kwh) <= 1.0 or new_kwh <= post_best_kwh) if (new_kwh and post_best_kwh) else True

        post_best_state = {
            "best_kwh": post_best_kwh,
            "best_action": post_best_act,
            "best_iteration": post_best_iter,
            "delta_from_best_kwh": post_delta,
            "is_global_best": post_is_best,
            "iterations_since_best": i - post_best_iter if post_best_iter else 0,
        }

        record = {
            "iteration": i,
            "timestamp": datetime.now().isoformat(),
            "significant_change_detected": bool(sig_change),
            "action_source": action_source,
            "llm_reasoning": llm_reasoning,
            "raw_llm_proposal": proposed_action,
            "action": final_action,
            "previous_action": previous_action,
            "safety_check": safety_report,
            "metrics": new_metrics,
            "modify_response": modify_response[:300],
            "baseline_kwh": baseline_kwh,
            "percent_savings": percent_savings,
            "percent_improvement": pct_improvement,
            "energy_improved": energy_improved,
            "operating_limit_status": {
                "equipment_at_min": eq_at_min,
                "equipment_at_max": eq_at_max,
                "lighting_at_min": lt_at_min,
                "lighting_at_max": lt_at_max,
            },
            "global_best_state": post_best_state,
            "equipment_action": eq_act,
            "lighting_action": lt_act,
        }
        records.append(record)
        metrics_history.append(new_metrics)
        action_history.append(final_action)

        if on_iteration:
            await on_iteration(record)

    return records
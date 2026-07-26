"""
api.py — EcoLoop AI FastAPI Backend
===================================
Exposes the 6 REST API endpoints specified in EcoLoop_AI_PRD.md (Section 7)
to power the React frontend dashboard:

    GET  /status
    GET  /metrics
    GET  /timeline
    GET  /results
    POST /start
    GET  /logs
"""

import asyncio
import json
import logging
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv

# 1. Load environment variables before importing agent_core
ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH)

import agent_core
from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("ecoloop_api")

# Initialize FastAPI App
app = FastAPI(
    title="EcoLoop AI API",
    description="Autonomous Building Energy Optimization Agent API",
    version="1.0.0",
)

# 9. CORS Middleware configuration allowing Vite dev server origin
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:3000",
        "*",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# MCP Docker Server Parameters
SERVER_PARAMS = StdioServerParameters(
    command="docker",
    args=[
        "run",
        "--rm",
        "-i",
        "-v",
        f"{agent_core.REPO_PATH}:/workspace",
        "-w",
        "/workspace/energyplus-mcp-server",
        "energyplus-mcp-dev",
        "uv",
        "run",
        "python",
        "-m",
        "energyplus_mcp_server.server",
    ],
)

# Global in-memory state
state_lock = asyncio.Lock()
simulation_status: Dict[str, Any] = {
    "state": "idle",  # "idle" | "running" | "complete" | "error"
    "current_iteration": 0,
    "total_iterations": 10,
}
timeline_records: List[Dict[str, Any]] = []
baseline_metrics: Dict[str, Any] = {
    "total_electricity_kwh": 42630.03,
    "zone_temp_avg_c": 22.0,
}


async def run_simulation_loop(total_iterations: int = 10):
    """
    Background Task: Executes the full closed loop via MCP Docker server.
    """
    global simulation_status, timeline_records, baseline_metrics

    logger.info(f"Starting simulation loop for {total_iterations} iterations...")
    
    async with state_lock:
        simulation_status = {
            "state": "running",
            "current_iteration": 0,
            "total_iterations": total_iterations,
        }
        timeline_records = []

    try:
        async with stdio_client(SERVER_PARAMS) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                logger.info("Connected to EnergyPlus MCP server via stdio.")

                # Requirement 2: Ensure "Zone Mean Air Temperature" is configured
                try:
                    out_vars_res = await session.call_tool(
                        "get_output_variables",
                        arguments={"idf_path": agent_core.IDF_PATH},
                    )
                    raw_vars_text = (
                        out_vars_res.content[0].text if out_vars_res.content else ""
                    )
                    if "Zone Mean Air Temperature" not in raw_vars_text:
                        logger.info("Adding 'Zone Mean Air Temperature' output variable to working IDF...")
                        await session.call_tool(
                            "add_output_variables",
                            arguments={
                                "idf_path": agent_core.IDF_PATH,
                                "variables": [["Zone Mean Air Temperature", "hourly"]],
                                "output_path": "sample_files/5ZoneAirCooled_working.idf",
                            },
                        )
                except Exception as e:
                    logger.warning(f"Output variable check/add warning: {e}")

                # 1. Load model
                logger.info("Loading IDF model...")
                await session.call_tool(
                    "load_idf_model",
                    arguments={"idf_path": agent_core.IDF_PATH},
                )

                async def on_iteration_callback(record):
                    global baseline_metrics
                    async with state_lock:
                        timeline_records.append(record)
                        if record["iteration"] == 0:
                            if record.get("metrics", {}).get("total_electricity_kwh"):
                                baseline_metrics = record["metrics"]
                        else:
                            simulation_status["current_iteration"] = record["iteration"]

                        # Save to energy_log.json
                        log_file = Path(agent_core.REPO_PATH) / "energy_log.json"
                        with open(log_file, "w") as f:
                            json.dump(timeline_records, f, indent=2)

                # Run full simulation loop using fixed agent_core orchestrator
                records = await agent_core.run_full_simulation_loop(
                    session=session,
                    num_iterations=total_iterations,
                    idf_path=agent_core.IDF_PATH,
                    weather_path=agent_core.WEATHER_PATH,
                    on_iteration=on_iteration_callback,
                )

                async with state_lock:
                    simulation_status["state"] = "complete"
                logger.info("Simulation run completed successfully.")

    except Exception as e:
        logger.error(f"Error in simulation loop: {e}", exc_info=True)
        async with state_lock:
            simulation_status["state"] = "error"


# ---------------------------------------------------------------------------
# API Endpoints matching PRD Section 7 & frontend/src/lib/types.ts
# ---------------------------------------------------------------------------

@app.get("/status")
async def get_status():
    """
    GET /status → { "state": "idle" | "running" | "complete" | "error", "current_iteration": int, "total_iterations": int }
    """
    async with state_lock:
        return dict(simulation_status)


@app.get("/metrics")
async def get_metrics():
    """
    GET /metrics → { "current_energy_kwh": float, "zone_temp_c": float, "comfort_status": "ok" | "warning", "equipment_load": float, "iteration": int }
    """
    async with state_lock:
        if not timeline_records:
            return {
                "current_energy_kwh": baseline_metrics.get("total_electricity_kwh", 42630.03),
                "zone_temp_c": baseline_metrics.get("zone_temp_avg_c") or 22.0,
                "comfort_status": "ok",
                "equipment_load": 8.0,
                "iteration": 0,
            }

        latest = timeline_records[-1]
        metrics = latest.get("metrics", {})
        safety = latest.get("safety_check") or {}
        action = latest.get("action") or {}

        eq_load = action.get("equipment_watts_per_area", action.get("watts_per_area", 8.0))
        lt_load = action.get("lighting_watts_per_area", 9.0)

        return {
            "current_energy_kwh": metrics.get("total_electricity_kwh", 0.0),
            "zone_temp_c": metrics.get("zone_temp_avg_c") or 22.0,
            "comfort_status": safety.get("comfort_status", "ok"),
            "equipment_load": eq_load,
            "lighting_load": lt_load,
            "iteration": latest.get("iteration", 0),
        }


@app.get("/timeline")
async def get_timeline():
    """
    GET /timeline → [ TimelineItem, ... ]
    """
    async with state_lock:
        return list(timeline_records)


@app.get("/results")
async def get_results():
    """
    GET /results → { "baseline_kwh": float, "final_kwh": float, "energy_saved_kwh": float, "percent_reduction": float, "comfort_maintained": bool, "llm_calls": int, "total_iterations": int }
    """
    async with state_lock:
        base_record = next((r for r in timeline_records if r.get("iteration") == 0), None)
        base_kwh = (
            base_record.get("metrics", {}).get("total_electricity_kwh")
            if base_record
            else baseline_metrics.get("total_electricity_kwh", 42630.03)
        )

        active_records = [r for r in timeline_records if r.get("iteration", 0) > 0]

        if not active_records:
            return {
                "baseline_kwh": base_kwh,
                "final_kwh": base_kwh,
                "energy_saved_kwh": 0.0,
                "percent_reduction": 0.0,
                "comfort_maintained": True,
                "llm_calls": 0,
                "total_iterations": 0,
            }

        final_kwh = active_records[-1].get("metrics", {}).get("total_electricity_kwh", base_kwh)
        saved_kwh = round(base_kwh - final_kwh, 2)
        pct_reduction = round(((base_kwh - final_kwh) / base_kwh) * 100, 2)
        comfort_ok = all(
            rec.get("safety_check", {}).get("comfort_status") != "warning"
            for rec in active_records
        )
        llm_calls_count = sum(
            1 for rec in active_records if rec.get("action_source") == "llm_generated"
        )

        return {
            "baseline_kwh": base_kwh,
            "final_kwh": final_kwh,
            "energy_saved_kwh": saved_kwh,
            "percent_reduction": pct_reduction,
            "comfort_maintained": comfort_ok,
            "llm_calls": llm_calls_count,
            "total_iterations": len(active_records),
        }



@app.post("/start")
async def start_simulation(
    background_tasks: BackgroundTasks, iterations: int = 10
):
    """
    POST /start → { "success": bool, "message": string }
    Starts background simulation loop if not already running.
    """
    async with state_lock:
        if simulation_status["state"] == "running":
            return {"success": False, "message": "Simulation is already running"}
        
        simulation_status["state"] = "running"
        simulation_status["current_iteration"] = 0
        simulation_status["total_iterations"] = iterations

    background_tasks.add_task(run_simulation_loop, total_iterations=iterations)
    return {"success": True, "message": f"Simulation started for {iterations} iterations"}


@app.post("/reset")
async def reset_simulation():
    """
    POST /reset → { "success": bool, "message": string }
    Clears in-memory simulation status and timeline records back to idle state.
    Does NOT touch energy_log.json or idf_versions/ on disk so historical evidence remains intact.
    """
    global simulation_status, timeline_records
    async with state_lock:
        simulation_status = {
            "state": "idle",
            "current_iteration": 0,
            "total_iterations": 0,
        }
        timeline_records = []

    return {"success": True, "message": "Simulation state reset successfully"}



@app.get("/logs")
async def get_logs():
    """
    GET /logs → raw energy_log.json content or timeline records for debugging.
    """
    log_file = Path(agent_core.REPO_PATH) / "energy_log.json"
    if log_file.exists():
        try:
            with open(log_file, "r") as f:
                return json.load(f)
        except Exception as e:
            raise HTTPException(status_code=500, detail=f"Failed to read energy_log.json: {e}")

    async with state_lock:
        return list(timeline_records)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("api:app", host="0.0.0.0", port=8000, reload=True)

"""
Eco-Loop Building Agent — Minimal Closed-Loop PoC
====================================================

Architecture:
  EnergyPlus (via EnergyPlus-MCP server, run in Docker)
        <--- MCP protocol (stdio) --->
  This script (Python, acts as the "orchestration bus")
        <--- HTTPS --->
  Groq API, serving an open-source LLM (Llama 3.1 8B)

Loop:
  1. Load the sample IDF model (1ZoneUncontrolled.idf)
  2. Run baseline simulation -> record energy use
  3. For N iterations:
       a. Read current output variables (temps, energy)
       b. Ask the local LLM: "given these metrics, what equipment/load
          change should we make to save energy while keeping comfort?"
       c. Parse the LLM's JSON response
       d. Apply the change via an MCP tool (e.g. modify_electric_equipment)
       e. Re-run the simulation
       f. Log the new energy number
  4. Plot baseline vs. final iteration energy use

Run:
    python eco_loop.py

Requirements:
    pip install mcp requests matplotlib
    Docker image `energyplus-mcp-dev` already built (you've done this)
    A Groq API key (free at https://console.groq.com/keys):
        export GROQ_API_KEY="gsk_..."
"""

import asyncio
import json
import os
import re
import requests
import pandas as pd
from pathlib import Path

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

# ---------------------------------------------------------------------------
# CONFIG — edit these two paths/values for your machine
# ---------------------------------------------------------------------------
REPO_PATH = str(Path(__file__).resolve().parent)  # assumes script sits at repo root
IDF_PATH = "sample_files/5ZoneAirCooled.idf"
WEATHER_PATH = "sample_files/USA_CA_San.Francisco.Intl.AP.724940_TMY3.epw"  # adjust if named differently
NUM_ITERATIONS = 4

# --- Groq API config ---
# Set your key first:  export GROQ_API_KEY="gsk_..."
GROQ_API_KEY = os.environ.get("GROQ_API_KEY")
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_MODEL = "llama-3.1-8b-instant"  # open-source model served via Groq's API
# Other options: "llama-3.3-70b-versatile", "mixtral-8x7b-32768"

if not GROQ_API_KEY:
    raise RuntimeError(
        "GROQ_API_KEY not set. Run: export GROQ_API_KEY='your-key-here' "
        "(get one free at https://console.groq.com/keys)"
    )

SERVER_PARAMS = StdioServerParameters(
    command="docker",
    args=[
        "run", "--rm", "-i",
        "-v", f"{REPO_PATH}:/workspace",
        "-w", "/workspace/energyplus-mcp-server",
        "energyplus-mcp-dev",
        "uv", "run", "python", "-m", "energyplus_mcp_server.server",
    ],
)


# ---------------------------------------------------------------------------
# LLM reasoning step
# ---------------------------------------------------------------------------
def ask_llm_for_action(metrics: dict, iteration: int) -> dict:
    """
    Sends current simulation metrics to Groq's hosted open-source LLM and
    asks for a single equipment/load adjustment. Forces JSON-only output.
    """
    system_prompt = (
        "You are an autonomous building energy manager AI. You always respond "
        "with a single valid JSON object and nothing else — no markdown, no "
        "explanation outside the JSON."
    )
    user_prompt = f"""Current simulation metrics (iteration {iteration}):
{json.dumps(metrics, indent=2)}

Your goal: reduce total energy consumption while keeping zone temperature
within a comfortable range (roughly 21-24 C).

Respond with ONLY a JSON object in this exact format:
{{"reasoning": "<one sentence>", "watts_per_area": <float between 3.0 and 12.0>}}

watts_per_area is the new equipment power density in W/m² to set for all zones (lower = less energy)."""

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
            "temperature": 0.3,
            "response_format": {"type": "json_object"},  # Groq supports forced JSON mode
        },
        timeout=60,
    )
    resp.raise_for_status()
    raw_text = resp.json()["choices"][0]["message"]["content"]

    # Defensive parse in case response_format isn't honored by the chosen model
    match = re.search(r"\{.*\}", raw_text, re.DOTALL)
    if not match:
        raise ValueError(f"LLM did not return parseable JSON:\n{raw_text}")
    return json.loads(match.group(0))


def extract_energy_metric(sim_result) -> dict:
    """
    Parses the real output_directory out of the MCP tool result, then reads
    the EnergyPlus Meter CSV (written to that folder) to get total facility
    electricity use in kWh. Docker mounts your repo as a shared volume, so
    these files exist directly on your Mac's filesystem too — no extra
    MCP round-trip needed.
    """
    # sim_result is a CallToolResult; grab the raw text content
    raw_text = sim_result.content[0].text if sim_result.content else ""

    # Pull output_directory out of the embedded JSON-ish text
    match = re.search(r'"output_directory":\s*"([^"]+)"', raw_text)
    if not match:
        return {"error": "could not find output_directory in tool result", "raw": raw_text[:300]}

    container_dir = match.group(1)  # e.g. /workspace/energyplus-mcp-server/outputs/...
    # Map container path -> host path (REPO_PATH is the repo root on your Mac)
    host_dir = container_dir.replace(
        "/workspace/energyplus-mcp-server", str(Path(REPO_PATH) / "energyplus-mcp-server")
    )

    meter_files = list(Path(host_dir).glob("*Meter.csv"))
    if not meter_files:
        return {"error": f"no Meter.csv found in {host_dir}"}

    df = pd.read_csv(meter_files[0])

    # Find the facility electricity column — try a few plausible names since
    # exact meter naming can vary by IDF/output config.
    candidates = ["Electricity:Facility", "Cooling:Electricity", "Electricity:HVAC"]
    energy_cols = [c for c in df.columns if any(name in c for name in candidates)]
    if not energy_cols:
        return {"error": "no relevant electricity meter column found", "columns": list(df.columns)}

    col = energy_cols[0]
    total_joules = df[col].sum()
    total_kwh = total_joules / 3.6e6  # J -> kWh

    return {
        "output_directory": host_dir,
        "total_electricity_kwh": round(total_kwh, 4),
        "num_timesteps": len(df),
    }


# ---------------------------------------------------------------------------
# Main closed loop
# ---------------------------------------------------------------------------
async def main():
    energy_log = []

    async with stdio_client(SERVER_PARAMS) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()

            tools = await session.list_tools()
            print(f"Connected. {len(tools.tools)} tools available.\n")

            # 1. Load model
            print("Loading IDF model...")
            await session.call_tool("load_idf_model", arguments={"idf_path": IDF_PATH})

            # 2. Baseline simulation
            print("Running baseline simulation...")
            baseline_result = await session.call_tool(
                "run_energyplus_simulation",
                arguments={
                    "idf_path": IDF_PATH,
                    "weather_file": WEATHER_PATH,
                    "annual": False,  # keep it short for fast iteration
                },
            )
            baseline_metrics = extract_energy_metric(baseline_result)
            energy_log.append(("baseline", baseline_metrics))
            print("Baseline done.\n")

            # 3. Iterative closed loop
            for i in range(1, NUM_ITERATIONS + 1):
                print(f"--- Iteration {i} ---")

                # a. Read current output variables
                output_vars = await session.call_tool(
                    "get_output_variables",
                    arguments={"idf_path": IDF_PATH},
                )
                metrics = extract_energy_metric(output_vars)

                # b/c. Ask LLM for an action
                try:
                    action = ask_llm_for_action(metrics, i)
                    print(f"LLM decided: {action}")
                except Exception as e:
                    print(f"LLM step failed ({e}), skipping iteration.")
                    continue

                # d. Apply the change — real schema requires "modifications" list
                modify_result = await session.call_tool(
                    "modify_electric_equipment",
                    arguments={
                        "idf_path": IDF_PATH,
                        "modifications": [
                            {
                                "target": "all",
                                "field_updates": {
                                    "Design_Level_Calculation_Method": "Watts/Area",
                                    "Watts_per_Floor_Area": action.get("watts_per_area", 8.0),
                                },
                            }
                        ],
                        "output_path": IDF_PATH,  # overwrite in place so the next sim actually uses this change
                    },
                )
                modify_text = modify_result.content[0].text if modify_result.content else ""
                print(f"modify_electric_equipment response: {modify_text[:500]}\n")

                # e. Re-run simulation
                sim_result = await session.call_tool(
                    "run_energyplus_simulation",
                    arguments={
                        "idf_path": IDF_PATH,
                        "weather_file": WEATHER_PATH,
                        "annual": False,
                    },
                )
                iter_metrics = extract_energy_metric(sim_result)
                energy_log.append((f"iteration_{i}", iter_metrics))
                print(f"Iteration {i} complete.\n")

    # 4. Save log for your dashboard / report
    with open("energy_log.json", "w") as f:
        json.dump(energy_log, f, indent=2)
    print("Saved energy_log.json — use this to build your savings dashboard.")


if __name__ == "__main__":
    asyncio.run(main())
# EcoLoop AI — Safety & Thermal Comfort Gate

## Purpose
The Safety Layer (`safety_comfort_check` in `agent_core.py`) serves as a deterministic physical boundary gate. It ensures that regardless of LLM output proposals, no invalid or non-compliant equipment parameters can be written to the building IDF file.

---

## Operating Bounds

| Control Parameter | Minimum Limit | Maximum Limit | Standard Reference |
| :--- | :---: | :---: | :--- |
| **Equipment Power Density** | `6.0 W/m²` | `10.0 W/m²` | Occupied Commercial Office |
| **Lighting Power Density** | `6.0 W/m²` | `9.0 W/m²` | ASHRAE 90.1 Office Standards |
| **Zone Mean Air Temperature** | `21.0°C` | `24.0°C` | Occupant Thermal Comfort Band |

---

## Clamping Logic

```python
clamp_eq = max(MIN_EQUIPMENT_WATTS_PER_AREA, min(MAX_EQUIPMENT_WATTS_PER_AREA, req_eq))
clamp_lt = max(MIN_LIGHTING_WATTS_PER_AREA, min(MAX_LIGHTING_WATTS_PER_AREA, req_lt))
```

If the requested LLM vector violates these limits, `clamped` is set to `True` and the values are pinned strictly to boundary limits before MCP modification tools are invoked.

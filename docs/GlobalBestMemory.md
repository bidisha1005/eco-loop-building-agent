# EcoLoop AI — Global Best State Memory Tracker

## Overview
Standard closed-loop feedback controllers suffer from local step myopia: if an LLM steps into a worse state, it can lose track of where the optimal state was. EcoLoop AI solves this by maintaining a long-term **Global Best State Memory** in Python that is injected directly into every LLM prompt context block.

---

## Precalculated Helper Metrics

Before every iteration, `agent_core.py` inspects all completed records and precalculates:

1. `best_kwh`: Minimum electricity consumption achieved across all completed iterations.
2. `best_action`: Control vector (`equipment_watts_per_area`, `lighting_watts_per_area`) that achieved `best_kwh`.
3. `delta_from_best_kwh`: Difference between current iteration energy and `best_kwh`.
4. `is_global_best`: Boolean flag (`True` if current energy is within `1.0 kWh` of `best_kwh`).
5. `iterations_since_best`: Number of iterations elapsed since `best_kwh` was discovered.

---

## Prompt Context Injection Example

```text
### Global Best State Context (Long-Term Memory):
- Best Energy Achieved So Far: 23,780.85 kWh (Achieved at Iteration #9)
- Best Control Vector So Far: Equipment = 8.5 W/m², Lighting = 6.0 W/m²
- Current Energy vs Best Energy: +0.0 kWh (is_global_best: True)
- Iterations Since Best Discovered: 0
```

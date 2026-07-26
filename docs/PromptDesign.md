# EcoLoop AI — Priority Decision Tree Prompt Specification

## Design Philosophy
Small language models (e.g., Llama 3.1 8B) can experience instruction ambiguity when presented with unordered rule lists. To guarantee deterministic decision-making without shifting optimization logic into Python, EcoLoop AI formats its prompt as an **Ordered Priority Decision Tree with Stop-on-First-Match Evaluation**.

---

## The 5-Level Priority Decision Tree

```text
Priority 1: Hard Limit Hold — Equipment at Minimum
  │
  ├─> IF Equipment at_min = True ──────> HOLD Equipment at 6.0 W/m²
  │
Priority 2: Hard Limit Hold — Lighting at Minimum
  │
  ├─> IF Lighting at_min = True ───────> HOLD Lighting at 6.0 W/m²
  │
Priority 3: Exploitation Hold — Global Optimum Reached
  │
  ├─> IF is_global_best = True AND Both at min ──> HOLD Everything
  │
Priority 4: Revert Worse Move — Energy Regression
  │
  ├─> IF is_global_best = False ───────> REVERT to Best Vector
  │
Priority 5: Exploration Step Down
  │
  └─> IF is_global_best = True AND Variable not at min ─> DECREASE Variable
```

---

## Strict Consistency Rules Enforced in Prompt
1. **Hold Rule**: If action is `"hold"`, proposed value MUST equal current value.
2. **Decrease Rule**: If action is `"decrease"`, proposed value MUST be strictly smaller than current value and `>= 6.0 W/m²`.
3. **No-Increase Constraint**: Never output higher numerical values when action is `"decrease"` or `"hold"`.

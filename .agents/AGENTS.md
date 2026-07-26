# EcoLoop AI — Agent Guidance Rules

## Closed-Loop Optimization Controller Rules

### Convergence Criteria & Autonomous Stopping Rules
- Avoid direction-blind symmetric thresholds (`abs(change) > X%`) or hardcoded iteration counts (`if iteration <= N`) when designing agent exploration stopping rules.
- Implement directional improvement metrics (`(prev - curr) / prev > MIN_IMPROVEMENT_PCT`) so LLM reasoning continues as long as optimization gains are being realized.
- Settle (reuse previous action) only when performance plateaus, flattens, or reverses, or force re-reasoning if safety/comfort bounds are violated.

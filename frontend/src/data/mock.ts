import {
  StatusResponse,
  MetricsResponse,
  TimelineItem,
  ResultsResponse
} from '../lib/types';

export const INITIAL_BASELINE_KWH = 42630.03;
export const TOTAL_SIMULATION_ITERATIONS = 10;

// Full dataset representing all 10 iterations of a simulation run
export const MOCK_FULL_TIMELINE: TimelineItem[] = [
  {
    iteration: 1,
    timestamp: '2026-07-25T06:30:00Z',
    significant_change_detected: true,
    action_source: 'llm_generated',
    llm_reasoning: 'Initial baseline evaluation. Moderately reducing equipment power density to lower base thermal load.',
    action: { watts_per_area: 8.5 },
    previous_action: { watts_per_area: 10.0 },
    safety_check: { passed: true, clamped: false },
    metrics: {
      total_electricity_kwh: 41200.50,
      zone_temp_avg_c: 22.8,
    },
    baseline_kwh: INITIAL_BASELINE_KWH,
    percent_savings: 3.35,
  },
  {
    iteration: 2,
    timestamp: '2026-07-25T06:32:00Z',
    significant_change_detected: true,
    action_source: 'llm_generated',
    llm_reasoning: 'Previous load reduction successfully lowered energy without impacting comfort. Trimming equipment load further.',
    action: { watts_per_area: 7.8 },
    previous_action: { watts_per_area: 8.5 },
    safety_check: { passed: true, clamped: false },
    metrics: {
      total_electricity_kwh: 39500.20,
      zone_temp_avg_c: 22.5,
    },
    baseline_kwh: INITIAL_BASELINE_KWH,
    percent_savings: 7.34,
  },
  {
    iteration: 3,
    timestamp: '2026-07-25T06:34:00Z',
    significant_change_detected: false,
    action_source: 'reused_previous',
    llm_reasoning: 'Reusing previous action (watts_per_area: 7.8) — no significant metric shift detected.',
    action: { watts_per_area: 7.8 },
    previous_action: { watts_per_area: 7.8 },
    safety_check: { passed: true, clamped: false },
    metrics: {
      total_electricity_kwh: 38900.10,
      zone_temp_avg_c: 22.4,
    },
    baseline_kwh: INITIAL_BASELINE_KWH,
    percent_savings: 8.75,
  },
  {
    iteration: 4,
    timestamp: '2026-07-25T06:36:00Z',
    significant_change_detected: true,
    action_source: 'llm_generated',
    llm_reasoning: 'Significant energy delta detected. Stepping down load to 6.5 W/m² while zone temperature remains stable.',
    action: { watts_per_area: 6.5 },
    previous_action: { watts_per_area: 7.8 },
    safety_check: { passed: true, clamped: false },
    metrics: {
      total_electricity_kwh: 37100.80,
      zone_temp_avg_c: 22.2,
    },
    baseline_kwh: INITIAL_BASELINE_KWH,
    percent_savings: 12.97,
  },
  {
    iteration: 5,
    timestamp: '2026-07-25T06:38:00Z',
    significant_change_detected: false,
    action_source: 'reused_previous',
    llm_reasoning: 'Reusing previous action (watts_per_area: 6.5) — steady state performance within comfort bounds.',
    action: { watts_per_area: 6.5 },
    previous_action: { watts_per_area: 6.5 },
    safety_check: { passed: true, clamped: false },
    metrics: {
      total_electricity_kwh: 36340.52,
      zone_temp_avg_c: 22.1,
    },
    baseline_kwh: INITIAL_BASELINE_KWH,
    percent_savings: 14.75,
  },
  {
    iteration: 6,
    timestamp: '2026-07-25T06:40:00Z',
    significant_change_detected: true,
    action_source: 'llm_generated',
    llm_reasoning: 'Optimizing for peak afternoon efficiency. Lowering load to 5.5 W/m².',
    action: { watts_per_area: 5.5 },
    previous_action: { watts_per_area: 6.5 },
    safety_check: { passed: true, clamped: false },
    metrics: {
      total_electricity_kwh: 35120.40,
      zone_temp_avg_c: 22.9,
    },
    baseline_kwh: INITIAL_BASELINE_KWH,
    percent_savings: 17.62,
  },
  {
    iteration: 7,
    timestamp: '2026-07-25T06:42:00Z',
    significant_change_detected: true,
    action_source: 'llm_generated',
    llm_reasoning: 'Attempted aggressive cut to 4.0 W/m²; safety gate clamped action to 4.8 W/m² to prevent thermal comfort boundary breach.',
    action: { watts_per_area: 4.8 },
    previous_action: { watts_per_area: 5.5 },
    safety_check: {
      passed: true,
      clamped: true,
      original_action: { watts_per_area: 4.0 },
      reason: 'Zone temp projected to exceed 24.0°C upper limit with 4.0 W/m²'
    },
    metrics: {
      total_electricity_kwh: 34200.15,
      zone_temp_avg_c: 23.6,
    },
    baseline_kwh: INITIAL_BASELINE_KWH,
    percent_savings: 19.77,
  },
  {
    iteration: 8,
    timestamp: '2026-07-25T06:44:00Z',
    significant_change_detected: false,
    action_source: 'reused_previous',
    llm_reasoning: 'Reusing clamped action (watts_per_area: 4.8) — maintaining optimal thermal equilibrium.',
    action: { watts_per_area: 4.8 },
    previous_action: { watts_per_area: 4.8 },
    safety_check: { passed: true, clamped: false },
    metrics: {
      total_electricity_kwh: 33850.60,
      zone_temp_avg_c: 23.4,
    },
    baseline_kwh: INITIAL_BASELINE_KWH,
    percent_savings: 20.59,
  },
  {
    iteration: 9,
    timestamp: '2026-07-25T06:46:00Z',
    significant_change_detected: true,
    action_source: 'llm_generated',
    llm_reasoning: 'Fine-tuning equipment profile to 5.0 W/m² for end-of-cycle thermal stability.',
    action: { watts_per_area: 5.0 },
    previous_action: { watts_per_area: 4.8 },
    safety_check: { passed: true, clamped: false },
    metrics: {
      total_electricity_kwh: 33600.80,
      zone_temp_avg_c: 22.8,
    },
    baseline_kwh: INITIAL_BASELINE_KWH,
    percent_savings: 21.18,
  },
  {
    iteration: 10,
    timestamp: '2026-07-25T06:48:00Z',
    significant_change_detected: false,
    action_source: 'reused_previous',
    llm_reasoning: 'Reusing action (watts_per_area: 5.0) — final simulation state reached.',
    action: { watts_per_area: 5.0 },
    previous_action: { watts_per_area: 5.0 },
    safety_check: { passed: true, clamped: false },
    metrics: {
      total_electricity_kwh: 33450.25,
      zone_temp_avg_c: 22.6,
    },
    baseline_kwh: INITIAL_BASELINE_KWH,
    percent_savings: 21.53,
  },
];

// Realistic in-progress simulation state (Iteration 5 of 10)
export const MOCK_IN_PROGRESS_STATUS: StatusResponse = {
  state: 'running',
  current_iteration: 5,
  total_iterations: TOTAL_SIMULATION_ITERATIONS,
};

export const MOCK_IN_PROGRESS_TIMELINE = MOCK_FULL_TIMELINE.slice(0, 5);

export const MOCK_IN_PROGRESS_METRICS: MetricsResponse = {
  current_energy_kwh: 36340.52,
  zone_temp_c: 22.1,
  comfort_status: 'ok',
  equipment_load: 6.5,
  iteration: 5,
};

// Final results when completed
export const MOCK_COMPLETE_RESULTS: ResultsResponse = {
  baseline_kwh: INITIAL_BASELINE_KWH,
  final_kwh: 33450.25,
  energy_saved_kwh: 9179.78,
  percent_reduction: 21.53,
  comfort_maintained: true,
  llm_calls: 5, // 5 LLM calls out of 10 iterations due to Reuse detector!
  total_iterations: TOTAL_SIMULATION_ITERATIONS,
};

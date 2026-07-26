import { useState, useEffect, useCallback, useRef } from 'react';
import {
  StatusResponse,
  MetricsResponse,
  TimelineItem,
  ResultsResponse
} from '../lib/types';
import {
  MOCK_IN_PROGRESS_STATUS,
  MOCK_IN_PROGRESS_METRICS,
  MOCK_IN_PROGRESS_TIMELINE,
  MOCK_FULL_TIMELINE,
  MOCK_COMPLETE_RESULTS,
  TOTAL_SIMULATION_ITERATIONS
} from '../data/mock';
import {
  fetchStatus,
  fetchMetrics,
  fetchTimeline,
  fetchResults,
  startSimulation as apiStartSimulation,
  resetSimulation as apiResetSimulation
} from '../lib/api';

const DEFAULT_IDLE_STATUS: StatusResponse = {
  state: 'idle',
  current_iteration: 0,
  total_iterations: 0,
};

const DEFAULT_INITIAL_METRICS: MetricsResponse = {
  current_energy_kwh: 42630.03,
  zone_temp_c: 22.0,
  comfort_status: 'ok',
  equipment_load: 8.0,
  iteration: 0,
};

export function useSimulation() {
  const [status, setStatus] = useState<StatusResponse>(DEFAULT_IDLE_STATUS);
  const [metrics, setMetrics] = useState<MetricsResponse>(DEFAULT_INITIAL_METRICS);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [results, setResults] = useState<ResultsResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isLiveBackend, setIsLiveBackend] = useState<boolean>(false);
  const [isMockStepping, setIsMockStepping] = useState<boolean>(false);
  
  const mockStepIndexRef = useRef<number>(1);

  // Helper to sync metrics & timeline from current mock step index
  const updateMockStateForIndex = (index: number) => {
    const currentTimeline = MOCK_FULL_TIMELINE.slice(0, index);
    const lastItem = currentTimeline[currentTimeline.length - 1];

    if (lastItem) {
      setTimeline(currentTimeline);
      setMetrics({
        current_energy_kwh: lastItem.metrics.total_electricity_kwh,
        zone_temp_c: lastItem.metrics.zone_temp_avg_c,
        comfort_status: lastItem.safety_check.passed ? 'ok' : 'warning',
        equipment_load: lastItem.action.watts_per_area,
        iteration: index,
      });
      setStatus({
        state: index >= TOTAL_SIMULATION_ITERATIONS ? 'complete' : 'running',
        current_iteration: index,
        total_iterations: TOTAL_SIMULATION_ITERATIONS,
      });

      if (index >= TOTAL_SIMULATION_ITERATIONS) {
        setResults(MOCK_COMPLETE_RESULTS);
        setIsMockStepping(false);
      }
    }
  };

  // Main polling & refresh function
  const refreshData = useCallback(async () => {
    try {
      const statusRes = await fetchStatus();
      setStatus(statusRes);

      if (statusRes.state === 'running' || statusRes.state === 'complete') {
        const [metricsRes, timelineRes] = await Promise.all([
          fetchMetrics(),
          fetchTimeline()
        ]);
        setMetrics(metricsRes);
        setTimeline(timelineRes);
      } else if (statusRes.state === 'idle') {
        // Clear timeline if backend status is idle
        setResults(null);
      }

      if (statusRes.state === 'complete') {
        const resultsRes = await fetchResults();
        setResults(resultsRes);
      }
    } catch (e) {
      console.error('Failed to fetch simulation data', e);
    }
  }, []);

  // Initial fetch on mount to eliminate mock flash
  useEffect(() => {
    let isMounted = true;

    async function initialFetch() {
      await refreshData();
      if (isMounted) {
        setIsLoading(false);
      }
    }

    initialFetch();

    return () => {
      isMounted = false;
    };
  }, [refreshData]);

  // Poll live backend every 2s if simulation state is running and not mock-stepping
  useEffect(() => {
    if (isMockStepping) return;

    const interval = setInterval(() => {
      refreshData();
    }, 2000);

    return () => clearInterval(interval);
  }, [refreshData, isMockStepping]);

  // Dev-only standalone mock stepping fallback
  useEffect(() => {
    if (!isMockStepping) return;

    const timer = setInterval(() => {
      mockStepIndexRef.current += 1;
      if (mockStepIndexRef.current <= TOTAL_SIMULATION_ITERATIONS) {
        updateMockStateForIndex(mockStepIndexRef.current);
      } else {
        setIsMockStepping(false);
      }
    }, 2000);

    return () => clearInterval(timer);
  }, [isMockStepping]);

  // Handler for starting simulation
  const handleStartSimulation = async () => {
    try {
      const res = await apiStartSimulation();
      if (res.success) {
        // Reset local timeline state for clean display
        setTimeline([]);
        setResults(null);
        setStatus({ state: 'running', current_iteration: 0, total_iterations: 10 });
        refreshData();
      }
    } catch (e) {
      console.error('Failed to start simulation', e);
    }
  };

  // Handler for resetting simulation
  const handleResetSimulation = async () => {
    try {
      await apiResetSimulation();
    } catch (e) {
      console.error('Backend reset error:', e);
    } finally {
      // Clear all local React state cleanly
      mockStepIndexRef.current = 1;
      setIsMockStepping(false);
      setResults(null);
      setTimeline([]);
      setMetrics(DEFAULT_INITIAL_METRICS);
      setStatus(DEFAULT_IDLE_STATUS);
    }
  };

  return {
    status,
    metrics,
    timeline,
    results,
    isLoading,
    isLiveBackend,
    isMockStepping,
    startSimulation: handleStartSimulation,
    resetSimulation: handleResetSimulation,
    refreshData,
  };
}

import React from 'react';
import { Play, RotateCcw, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { StatusResponse } from '../lib/types';

interface SimulationControlsProps {
  status: StatusResponse;
  isMockStepping: boolean;
  onStart: () => void;
  onReset: () => void;
}

export const SimulationControls: React.FC<SimulationControlsProps> = ({
  status,
  isMockStepping,
  onStart,
  onReset,
}) => {
  const isRunning = status.state === 'running';
  const isComplete = status.state === 'complete';
  const progressPercent = status.total_iterations > 0
    ? Math.min(100, Math.round((status.current_iteration / status.total_iterations) * 100))
    : 0;

  return (
    <div className="bg-surface border border-border rounded-xl p-5 shadow-lg mb-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
        {/* Title & Status Badge */}
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-white tracking-tight">Simulation Control</h2>
          <div className="flex items-center gap-2">
            {isRunning && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse mr-1.5" />
                Running Simulation
              </span>
            )}
            {isComplete && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                Simulation Complete
              </span>
            )}
            {status.state === 'idle' && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800 text-slate-400 border border-slate-700">
                Idle / Ready
              </span>
            )}
            {status.state === 'error' && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20">
                <AlertCircle className="w-3.5 h-3.5 mr-1" />
                Simulation Error
              </span>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3">
          <button
            onClick={onReset}
            disabled={isRunning && !isMockStepping}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors border border-slate-700"
            title="Reset backend & UI simulation state"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset State
          </button>

          <button
            onClick={onStart}
            disabled={isRunning}
            className="flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:bg-blue-900/50 disabled:text-slate-400 disabled:cursor-not-allowed rounded-lg shadow-md hover:shadow-blue-500/20 transition-all border border-blue-500/30"
          >
            {isRunning ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-blue-300" />
                Simulating ({status.current_iteration}/{status.total_iterations})...
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                Start Autonomous Simulation
              </>
            )}
          </button>
        </div>
      </div>

      {/* Progress bar and iteration counter */}
      <div className="space-y-2">
        <div className="flex justify-between text-xs font-medium text-slate-400">
          <span>Iteration Progress</span>
          <span className="font-mono tabular-nums text-slate-200">
            {status.current_iteration} / {status.total_iterations} ({progressPercent}%)
          </span>
        </div>
        
        {/* Progress Bar Container */}
        <div className="w-full bg-slate-900 rounded-full h-2.5 overflow-hidden border border-slate-800 p-0.5">
          <div
            className="bg-gradient-to-r from-blue-600 to-emerald-500 h-full rounded-full transition-all duration-500 ease-out"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>
    </div>
  );
};

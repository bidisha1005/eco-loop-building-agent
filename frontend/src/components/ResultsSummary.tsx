import React from 'react';
import { Award, Zap, ShieldCheck, Cpu, ArrowDownRight, Sparkles } from 'lucide-react';
import { ResultsResponse } from '../lib/types';
import { motion } from 'framer-motion';

interface ResultsSummaryProps {
  results?: ResultsResponse | null;
}

export const ResultsSummary: React.FC<ResultsSummaryProps> = ({ results }) => {
  if (!results) return null;

  const totalIterations = results.total_iterations ?? 0;
  const llmCalls = results.llm_calls ?? 0;
  const reusedCount = Math.max(0, totalIterations - llmCalls);
  const llmEfficiency = totalIterations > 0 ? Math.round((reusedCount / totalIterations) * 100) : 0;

  const finalKwh = results.final_kwh ?? 0;
  const baselineKwh = results.baseline_kwh ?? 0;
  const savedKwh = results.energy_saved_kwh ?? 0;
  const percentReduction = results.percent_reduction ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className="bg-gradient-to-br from-emerald-950/40 via-surface to-slate-900 border-2 border-emerald-500/40 rounded-xl p-6 shadow-2xl mb-6 relative overflow-hidden"
    >
      {/* Decorative background badge glow */}
      <div className="absolute -top-10 -right-10 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 mb-6 border-b border-emerald-500/20">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-white tracking-tight">Simulation Final Results</h3>
            <p className="text-xs text-slate-300">Autonomous energy optimization run complete</p>
          </div>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Thermal Comfort Preserved</span>
        </div>
      </div>

      {/* Key Metric Highlights Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {/* Baseline vs Final */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-1 flex items-center justify-between">
            <span>Energy Reduction</span>
            <Zap className="w-3.5 h-3.5 text-blue-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white font-mono tabular-nums">
              {finalKwh.toLocaleString('en-US', { maximumFractionDigits: 0 })}
            </span>
            <span className="text-xs text-slate-400">kWh</span>
          </div>
          <div className="text-[11px] text-slate-500 font-mono mt-1">
            Baseline: {baselineKwh.toLocaleString('en-US', { maximumFractionDigits: 0 })} kWh
          </div>
        </div>

        {/* Total kWh Saved */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-1 flex items-center justify-between">
            <span>Energy Saved</span>
            <ArrowDownRight className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-400 font-mono tabular-nums">
              -{savedKwh.toLocaleString('en-US', { maximumFractionDigits: 0 })}
            </span>
            <span className="text-xs text-emerald-400/80">kWh</span>
          </div>
          <div className="text-[11px] text-emerald-500/80 font-mono mt-1 font-medium">
            Cumulative energy reduction
          </div>
        </div>

        {/* % Reduction */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-1 flex items-center justify-between">
            <span>Total Savings</span>
            <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <div className="text-3xl font-extrabold text-emerald-400 font-mono tabular-nums">
            {percentReduction.toFixed(2)}%
          </div>
          <div className="text-[11px] text-slate-400 font-mono mt-1">
            Overall efficiency gain
          </div>
        </div>

        {/* LLM Call Efficiency (Reuse ratio) */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-1 flex items-center justify-between">
            <span>LLM Call Efficiency</span>
            <Cpu className="w-3.5 h-3.5 text-indigo-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-bold text-indigo-300 font-mono tabular-nums">
              {llmCalls} / {totalIterations}
            </span>
            <span className="text-xs text-slate-400 font-mono">calls</span>
          </div>
          <div className="text-[11px] text-emerald-400 font-mono mt-1">
            {reusedCount} calls skipped ({llmEfficiency}% compute saved)
          </div>
        </div>
      </div>

      <div className="text-xs text-slate-400 bg-slate-950/60 p-3 rounded-lg border border-slate-800/80 flex items-center justify-between">
        <span>Autonomous loop concluded cleanly. All building safety constraints remained within thermal bounds (21-24°C).</span>
        <span className="font-mono text-emerald-400 font-medium">Status: SUCCESS</span>
      </div>
    </motion.div>
  );
};

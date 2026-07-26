import React from 'react';
import { Bot, RefreshCw, ArrowRight, ShieldCheck, ShieldAlert, Cpu, Sparkles } from 'lucide-react';
import { TimelineItem } from '../lib/types';

interface DecisionPanelProps {
  latestIteration?: TimelineItem;
}

export const DecisionPanel: React.FC<DecisionPanelProps> = ({ latestIteration }) => {
  if (!latestIteration) {
    return (
      <div className="bg-surface border border-border rounded-xl p-6 shadow-md mb-6 text-center text-slate-400">
        No decision recorded yet.
      </div>
    );
  }

  const isLLMGenerated = latestIteration.action_source === 'llm_generated';
  const isClamped = latestIteration.safety_check?.clamped ?? false;
  
  const prevEq = latestIteration.previous_action?.equipment_watts_per_area ?? latestIteration.previous_action?.watts_per_area;
  const currentEq = latestIteration.action?.equipment_watts_per_area ?? latestIteration.action?.watts_per_area ?? 8.0;
  
  const prevLt = latestIteration.previous_action?.lighting_watts_per_area;
  const currentLt = latestIteration.action?.lighting_watts_per_area ?? 7.0;

  const reasoning = latestIteration.llm_reasoning || 'No reasoning available.';
  const timestamp = latestIteration.timestamp ? new Date(latestIteration.timestamp).toLocaleTimeString() : 'N/A';

  return (
    <div className="bg-surface border border-border rounded-xl p-6 shadow-lg mb-6 relative overflow-hidden">
      {/* Decorative subtle background gradient glow based on action source */}
      <div
        className={`absolute top-0 right-0 w-96 h-96 pointer-events-none rounded-full blur-3xl opacity-5 transition-all ${
          isLLMGenerated ? 'bg-blue-500' : 'bg-emerald-500'
        }`}
      />

      {/* Header with Title and Action Source Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-5 border-b border-border">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 border border-blue-500/20">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-white tracking-tight">AI Agent Decision Engine</h3>
            <p className="text-xs text-slate-400">
              Iteration #{latestIteration.iteration ?? 1} • Logged at{' '}
              <span className="font-mono">{timestamp}</span>
            </p>
          </div>
        </div>

        {/* Action Source Badge — FIRST CLASS UI ELEMENT PER PRD */}
        <div className="flex items-center gap-2">
          {isLLMGenerated ? (
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/30 shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-blue-400 animate-pulse" />
              <span>Closed-Loop LLM Call</span>
              <span className="text-[10px] bg-blue-500/20 px-1.5 py-0.5 rounded text-blue-200 uppercase tracking-wider">Groq Llama 3.1</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shadow-sm">
              <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
              <span>Reused Action</span>
              <span className="text-[10px] bg-emerald-500/20 px-1.5 py-0.5 rounded text-emerald-200 uppercase tracking-wider">Converged</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Grid: Reasoning + Side-by-Side Action Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Reasoning Callout Box (Spans 2 columns on lg) */}
        <div className="lg:col-span-2 space-y-3">
          <label className="text-xs font-medium uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
            <span>Agent Closed-Loop Reasoning</span>
          </label>
          
          <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 font-mono text-sm leading-relaxed text-slate-200 relative">
            <p className="italic text-slate-300">"{reasoning}"</p>
          </div>

          {/* Safety Gate Status Banner */}
          <div className="flex items-center justify-between text-xs px-3.5 py-2.5 rounded-lg bg-slate-900/40 border border-slate-800/80">
            <div className="flex items-center gap-2">
              {isClamped ? (
                <ShieldAlert className="w-4 h-4 text-amber-400" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              )}
              <span className="font-medium text-slate-300">Thermal Comfort Safety Gate:</span>
              <span className={isClamped ? 'text-amber-400 font-semibold' : 'text-emerald-400 font-semibold'}>
                {isClamped ? 'ACTION CLAMPED' : 'PASSED (21-24°C Bound)'}
              </span>
            </div>
            {isClamped && latestIteration.safety_check?.original_action && (
              <span className="text-amber-400/90 font-mono text-[11px]">
                Clamped to hard safety limits (3-12 W/m²)
              </span>
            )}
          </div>
        </div>

        {/* Side-by-Side Action Comparison Box */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-4 flex flex-col justify-between">
          <label className="text-xs font-medium uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-3">
            <Cpu className="w-3.5 h-3.5 text-blue-400" />
            <span>Multi-Variable Action Shift</span>
          </label>

          <div className="flex items-center justify-between gap-2 my-auto py-2 px-3 bg-slate-950/60 rounded-lg border border-slate-800/60">
            {/* Previous Action */}
            <div className="text-center flex-1">
              <div className="text-[11px] font-medium text-slate-500 uppercase tracking-wider mb-1">Previous</div>
              <div className="text-xs font-bold text-slate-400 font-mono tabular-nums">
                Eq: {typeof prevEq === 'number' ? `${prevEq.toFixed(1)}` : '10.0'}
              </div>
              <div className="text-xs font-bold text-slate-400 font-mono tabular-nums mt-1">
                Lt: {typeof prevLt === 'number' ? `${prevLt.toFixed(1)}` : '9.0'}
              </div>
            </div>

            {/* Transition Arrow */}
            <div className="p-1.5 rounded-full bg-slate-800 text-blue-400">
              <ArrowRight className="w-4 h-4" />
            </div>

            {/* Current Action */}
            <div className="text-center flex-1">
              <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wider mb-1">Applied</div>
              <div className="text-xs font-bold text-emerald-400 font-mono tabular-nums">
                Eq: {currentEq.toFixed(1)} W/m²
              </div>
              <div className="text-xs font-bold text-emerald-400 font-mono tabular-nums mt-1">
                Lt: {currentLt.toFixed(1)} W/m²
              </div>
            </div>
          </div>

          <div className="mt-3 text-[11px] text-slate-400 text-center font-mono">
            <span>Optimizing Equipment & Lighting simultaneously</span>
          </div>
        </div>

      </div>
    </div>
  );
};

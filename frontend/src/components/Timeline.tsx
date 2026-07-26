import React from 'react';
import { Sparkles, RefreshCw, ShieldAlert } from 'lucide-react';
import { TimelineItem } from '../lib/types';

interface TimelineProps {
  timeline?: TimelineItem[];
}

export const Timeline: React.FC<TimelineProps> = ({ timeline = [] }) => {
  return (
    <div className="bg-surface border border-border rounded-xl p-5 shadow-lg mb-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-base font-semibold text-white tracking-tight">Iteration Log Timeline</h3>
          <p className="text-xs text-slate-400">Chronological history of agent decisions, safety checks, and simulation metrics</p>
        </div>
        <div className="text-xs text-slate-400 font-mono">
          Total Logs: <span className="text-white font-semibold">{timeline.length}</span>
        </div>
      </div>

      {/* Capped height scrollable table container */}
      <div className="max-h-80 overflow-y-auto border border-slate-800 rounded-lg">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="sticky top-0 bg-slate-900 text-slate-400 font-medium uppercase tracking-wider border-b border-slate-800">
            <tr>
              <th className="py-3 px-4">Iter #</th>
              <th className="py-3 px-4">Source</th>
              <th className="py-3 px-4">Decision Reasoning</th>
              <th className="py-3 px-4">Equipment Load</th>
              <th className="py-3 px-4">Energy (kWh)</th>
              <th className="py-3 px-4">Zone Temp</th>
              <th className="py-3 px-4 text-right">Savings</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80 bg-slate-950/40">
            {timeline.slice().reverse().map((item, idx) => {
              const isLLM = item?.action_source === 'llm_generated';
              const isClamped = item?.safety_check?.clamped ?? false;
              const loadWatts = item?.action?.watts_per_area ?? 0;
              const kwh = item?.metrics?.total_electricity_kwh ?? 0;
              const tempAvg = item?.metrics?.zone_temp_avg_c ?? 22.0;
              const savings = item?.percent_savings ?? 0;

              return (
                <tr key={item?.iteration ?? idx} className="hover:bg-slate-900/60 transition-colors font-mono">
                  {/* Iteration */}
                  <td className="py-3 px-4 font-semibold text-slate-200 tabular-nums">
                    #{item?.iteration ?? idx + 1}
                  </td>

                  {/* Action Source */}
                  <td className="py-3 px-4">
                    {isLLM ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20">
                        <Sparkles className="w-3 h-3" />
                        LLM
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        <RefreshCw className="w-3 h-3" />
                        Reused
                      </span>
                    )}
                  </td>

                  {/* Reasoning */}
                  <td className="py-3 px-4 font-sans text-slate-300 max-w-md truncate" title={item?.llm_reasoning || ''}>
                    {isClamped && (
                      <span className="inline-flex items-center gap-1 text-amber-400 mr-1.5 font-mono text-[10px] bg-amber-500/10 px-1 py-0.2 rounded">
                        <ShieldAlert className="w-3 h-3" />
                        CLAMPED
                      </span>
                    )}
                    {item?.llm_reasoning || 'No reasoning specified'}
                  </td>

                  {/* Equipment Load */}
                  <td className="py-3 px-4 text-slate-300 tabular-nums">
                    {loadWatts.toFixed(1)} W/m²
                  </td>

                  {/* Energy */}
                  <td className="py-3 px-4 text-slate-200 tabular-nums">
                    {kwh.toLocaleString('en-US', {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    })}
                  </td>

                  {/* Temp */}
                  <td className="py-3 px-4 tabular-nums">
                    <span className={tempAvg > 23.5 ? 'text-amber-400' : 'text-emerald-400'}>
                      {tempAvg.toFixed(1)}°C
                    </span>
                  </td>

                  {/* Savings */}
                  <td className="py-3 px-4 text-right font-semibold text-emerald-400 tabular-nums">
                    +{savings.toFixed(2)}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

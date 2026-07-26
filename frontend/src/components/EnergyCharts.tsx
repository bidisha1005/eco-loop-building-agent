import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceArea,
  ReferenceLine,
  Legend
} from 'recharts';
import { TimelineItem } from '../lib/types';

interface EnergyChartsProps {
  timeline?: TimelineItem[];
  baselineKwh?: number;
}

export const EnergyCharts: React.FC<EnergyChartsProps> = ({
  timeline = [],
  baselineKwh = 42630.03,
}) => {
  // Format timeline data for charts with robust null checks
  const chartData = timeline.map((item, idx) => ({
    iteration: `Iter ${item?.iteration ?? idx + 1}`,
    rawIteration: item?.iteration ?? idx + 1,
    energy: item?.metrics?.total_electricity_kwh ?? baselineKwh,
    baseline: baselineKwh,
    temperature: item?.metrics?.zone_temp_avg_c ?? 22.0,
    savings: item?.percent_savings ?? 0,
    load: item?.action?.watts_per_area ?? 8.0,
    source: item?.action_source === 'llm_generated' ? 'LLM' : 'Reused',
  }));

  const latestSavings = timeline.length > 0 ? (timeline[timeline.length - 1]?.percent_savings ?? 0) : 0;

  // Custom tooltip styling matching dark mode design system
  const customTooltipStyle = {
    backgroundColor: '#0f172a',
    borderColor: '#334155',
    borderRadius: '8px',
    color: '#f8fafc',
    fontSize: '12px',
    fontFamily: 'JetBrains Mono, monospace',
    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)',
  };

  return (
    <div className="mb-6 space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-white tracking-tight">Performance Analytics</h3>
        <div className="flex items-center gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
            <span>AI Energy (kWh)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span>Zone Temp (°C)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/20 border border-emerald-500/50" />
            <span>Comfort Band (21-24°C)</span>
          </div>
        </div>
      </div>

      {/* 2x2 Grid of Recharts Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Panel 1: Energy vs. Iteration */}
        <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h4 className="text-sm font-semibold text-slate-200">Energy Consumption Trend</h4>
              <p className="text-xs text-slate-400">Total electricity usage (kWh) across iterations</p>
            </div>
            <span className="text-xs font-mono font-medium text-blue-400 bg-blue-500/10 px-2 py-1 rounded border border-blue-500/20">
              kWh
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="iteration" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis
                  domain={['dataMin - 1000', 'dataMax + 1000']}
                  stroke="#64748b"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(val) => `${((val || 0) / 1000).toFixed(1)}k`}
                />
                <Tooltip
                  contentStyle={customTooltipStyle}
                  formatter={(val: number) => [`${(val || 0).toLocaleString()} kWh`, 'Energy']}
                />
                <ReferenceLine y={baselineKwh} stroke="#ef4444" strokeDasharray="4 4" label={{ value: 'Baseline', fill: '#ef4444', fontSize: 10, position: 'top' }} />
                <Line
                  type="monotone"
                  dataKey="energy"
                  stroke="#3b82f6"
                  strokeWidth={2.5}
                  dot={{ fill: '#3b82f6', r: 4 }}
                  activeDot={{ r: 6, stroke: '#60a5fa', strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Panel 2: Temperature vs. Iteration WITH 21-24°C COMFORT BAND */}
        <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h4 className="text-sm font-semibold text-slate-200">Zone Temperature Control</h4>
              <p className="text-xs text-slate-400">Average zone temperature (°C) within safety limits</p>
            </div>
            <span className="text-xs font-mono font-medium text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20">
              21°C – 24°C Band
            </span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="iteration" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis domain={[20, 25]} stroke="#64748b" tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={customTooltipStyle}
                  formatter={(val: number) => [`${(val || 0).toFixed(1)} °C`, 'Zone Temp']}
                />
                {/* 21-24°C Comfort Band Shading */}
                <ReferenceArea y1={21} y2={24} fill="#10b981" fillOpacity={0.12} />
                <ReferenceLine y={21} stroke="#10b981" strokeDasharray="3 3" strokeOpacity={0.5} />
                <ReferenceLine y={24} stroke="#10b981" strokeDasharray="3 3" strokeOpacity={0.5} />
                <Line
                  type="monotone"
                  dataKey="temperature"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ fill: '#10b981', r: 4 }}
                  activeDot={{ r: 6, stroke: '#34d399', strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Panel 3: Baseline vs. AI Energy Comparison */}
        <div className="bg-surface border border-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h4 className="text-sm font-semibold text-slate-200">Baseline vs. AI Optimized Energy</h4>
              <p className="text-xs text-slate-400">Direct comparison against non-optimized baseline</p>
            </div>
            <span className="text-xs font-mono font-medium text-slate-400">Comparison</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="iteration" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis
                  domain={[0, 45000]}
                  stroke="#64748b"
                  tick={{ fontSize: 11 }}
                  tickFormatter={(val) => `${((val || 0) / 1000).toFixed(0)}k`}
                />
                <Tooltip contentStyle={customTooltipStyle} />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} />
                <Bar dataKey="baseline" name="Baseline (kWh)" fill="#334155" radius={[4, 4, 0, 0]} />
                <Bar dataKey="energy" name="AI Optimized (kWh)" fill="#0284c7" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Panel 4: Cumulative Percentage Savings */}
        <div className="bg-surface border border-border rounded-xl p-5 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h4 className="text-sm font-semibold text-slate-200">Cumulative Savings Growth</h4>
              <p className="text-xs text-slate-400">Percentage reduction over baseline</p>
            </div>
            <div className="text-right">
              <span className="text-xl font-bold font-mono text-emerald-400 tabular-nums">
                +{(latestSavings || 0).toFixed(1)}%
              </span>
              <div className="text-[10px] text-slate-400 font-medium">Current Savings</div>
            </div>
          </div>
          <div className="h-56 w-full mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="iteration" stroke="#64748b" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 30]} stroke="#64748b" tick={{ fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
                <Tooltip
                  contentStyle={customTooltipStyle}
                  formatter={(val: number) => [`${(val || 0).toFixed(2)}%`, 'Savings']}
                />
                <Line
                  type="monotone"
                  dataKey="savings"
                  stroke="#34d399"
                  strokeWidth={2.5}
                  dot={{ fill: '#34d399', r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

      </div>
    </div>
  );
};

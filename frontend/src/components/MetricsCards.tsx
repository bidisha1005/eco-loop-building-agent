import React from 'react';
import { Zap, Thermometer, ShieldCheck, ShieldAlert, Cpu, Repeat } from 'lucide-react';
import { MetricsResponse, StatusResponse } from '../lib/types';

interface MetricsCardsProps {
  metrics?: MetricsResponse | null;
  status?: StatusResponse | null;
  baselineKwh?: number;
}

export const MetricsCards: React.FC<MetricsCardsProps> = ({
  metrics,
  status,
  baselineKwh = 42630.03,
}) => {
  const currentEnergy = metrics?.current_energy_kwh ?? baselineKwh;
  const zoneTemp = metrics?.zone_temp_c ?? 22.0;
  const comfortStatus = metrics?.comfort_status ?? 'ok';
  const equipmentLoad = metrics?.equipment_load ?? 8.0;
  const currentIter = status?.current_iteration ?? 0;
  const totalIter = status?.total_iterations ?? 5;

  const percentSavings = baselineKwh > 0 ? (((baselineKwh - currentEnergy) / baselineKwh) * 100) : 0;
  const isComfortOk = comfortStatus === 'ok';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
      {/* 1. Current Energy */}
      <div className="bg-surface border border-border rounded-xl p-4 shadow-sm relative overflow-hidden group hover:border-slate-700 transition-colors">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-medium uppercase tracking-wider">Current Energy</span>
          <Zap className="w-4 h-4 text-blue-400" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold text-white font-mono tabular-nums">
            {currentEnergy.toLocaleString('en-US', {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })}
          </span>
          <span className="text-xs font-medium text-slate-400">kWh</span>
        </div>
        <div className="mt-2 text-xs font-medium text-emerald-400 flex items-center gap-1 font-mono tabular-nums">
          <span>↓ {percentSavings.toFixed(1)}%</span>
          <span className="text-slate-500 font-sans text-[11px]">vs baseline</span>
        </div>
      </div>

      {/* 2. Zone Temperature */}
      <div className="bg-surface border border-border rounded-xl p-4 shadow-sm relative overflow-hidden group hover:border-slate-700 transition-colors">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-medium uppercase tracking-wider">Zone Temp</span>
          <Thermometer className="w-4 h-4 text-emerald-400" />
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-2xl font-bold text-white font-mono tabular-nums">
            {zoneTemp.toFixed(1)}
          </span>
          <span className="text-xs font-medium text-slate-400">°C</span>
        </div>
        <div className="mt-2 text-[11px] font-medium text-slate-400">
          Comfort Band: <span className="font-mono text-emerald-400 font-semibold">21–24°C</span>
        </div>
      </div>

      {/* 3. Comfort Status */}
      <div
        className={`bg-surface border rounded-xl p-4 shadow-sm relative overflow-hidden transition-colors ${
          isComfortOk ? 'border-border hover:border-slate-700' : 'border-amber-500/50 bg-amber-950/20'
        }`}
      >
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-medium uppercase tracking-wider">Comfort Status</span>
          {isComfortOk ? (
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-amber-400" />
          )}
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`text-2xl font-bold ${
              isComfortOk ? 'text-emerald-400' : 'text-amber-400 font-mono'
            }`}
          >
            {isComfortOk ? 'OPTIMAL' : 'WARNING'}
          </span>
        </div>
        <div className="mt-2 text-[11px] font-medium text-slate-400">
          {isComfortOk ? 'Safety check passed' : 'Temperature approaching threshold'}
        </div>
      </div>

      {/* 4. Equipment & Lighting Load */}
      <div className="bg-surface border border-border rounded-xl p-4 shadow-sm relative overflow-hidden group hover:border-slate-700 transition-colors">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-medium uppercase tracking-wider">Control Vector</span>
          <Cpu className="w-4 h-4 text-blue-400" />
        </div>
        <div className="flex items-baseline gap-1">
          <span className="text-lg font-bold text-white font-mono tabular-nums">
            Eq: {equipmentLoad.toFixed(1)}
          </span>
          <span className="text-xs font-medium text-slate-400">W/m²</span>
        </div>
        <div className="mt-1 text-[11px] font-medium text-slate-400 font-mono flex items-center gap-1">
          <span>Lt: {(metrics?.lighting_load ?? 9.0).toFixed(1)} W/m²</span>
        </div>
      </div>

      {/* 5. Iteration */}
      <div className="bg-surface border border-border rounded-xl p-4 shadow-sm relative overflow-hidden group hover:border-slate-700 transition-colors">
        <div className="flex items-center justify-between text-slate-400 mb-2">
          <span className="text-xs font-medium uppercase tracking-wider">Iteration</span>
          <Repeat className="w-4 h-4 text-indigo-400" />
        </div>
        <div className="flex items-baseline gap-1">
          <span className="text-2xl font-bold text-white font-mono tabular-nums">
            {currentIter}
          </span>
          <span className="text-sm font-medium text-slate-500 font-mono tabular-nums">
            / {totalIter}
          </span>
        </div>
        <div className="mt-2 text-[11px] font-medium text-slate-400">
          Closed-loop optimization
        </div>
      </div>
    </div>
  );
};

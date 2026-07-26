import React from 'react';
import { Activity, ShieldCheck, Database, Layers } from 'lucide-react';
import { StatusResponse } from '../lib/types';

interface HeaderProps {
  status: StatusResponse;
  isLiveBackend: boolean;
}

export const Header: React.FC<HeaderProps> = ({ status, isLiveBackend }) => {
  const isRunning = status.state === 'running';

  return (
    <header className="sticky top-0 z-50 bg-[#090d16]/90 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-8 py-3.5 shadow-md">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        {/* Left: Brand / Title */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-emerald-500 flex items-center justify-center shadow-lg shadow-blue-500/20">
            <Activity className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-white">EcoLoop AI</h1>
              <span className="text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                Building Ops Center
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Autonomous Building Energy Optimization Agent • EnergyPlus Closed Loop
            </p>
          </div>
        </div>

        {/* Right: Live Pulse & Backend Status Badge */}
        <div className="flex items-center gap-3">
          {/* Simulation Activity Indicator */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs">
            {isRunning ? (
              <>
                <span className="relative flex h-2.5 w-2.5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                </span>
                <span className="font-mono text-emerald-400 font-medium">LIVE LOOP RUNNING</span>
              </>
            ) : (
              <>
                <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                <span className="font-mono text-slate-400 font-medium">SYSTEM IDLE</span>
              </>
            )}
          </div>

          {/* Standalone vs Live Backend Badge */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono text-slate-400">
            {isLiveBackend ? (
              <>
                <Database className="w-3.5 h-3.5 text-blue-400" />
                <span className="text-blue-400">FastAPI Live</span>
              </>
            ) : (
              <>
                <Layers className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Standalone Mock</span>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

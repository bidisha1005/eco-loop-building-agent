import React from 'react';
import { Cpu, ShieldCheck, Heart } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-slate-800/80 bg-slate-950 py-6 px-4 sm:px-8 text-slate-500 text-xs mt-12">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-blue-500" />
          <span className="font-semibold text-slate-300">EcoLoop AI</span>
          <span>— Autonomous EnergyPlus MCP + Groq Agent Architecture</span>
        </div>
        <div className="flex items-center gap-4 text-slate-400 font-mono text-[11px]">
          <span>Safety Gate: 21-24°C Bound</span>
          <span>•</span>
          <span>Significant Change Detector Active</span>
        </div>
      </div>
    </footer>
  );
};

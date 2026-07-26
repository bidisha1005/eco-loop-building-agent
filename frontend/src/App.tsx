import React, { Component, ErrorInfo, ReactNode } from 'react';
import { useSimulation } from './hooks/useSimulation';
import { Header } from './components/Header';
import { SimulationControls } from './components/SimulationControls';
import { MetricsCards } from './components/MetricsCards';
import { DecisionPanel } from './components/DecisionPanel';
import { EnergyCharts } from './components/EnergyCharts';
import { Timeline } from './components/Timeline';
import { ResultsSummary } from './components/ResultsSummary';
import { Footer } from './components/Footer';
import { AlertCircle, RotateCcw } from 'lucide-react';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught UI error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#090d16] text-slate-100 flex items-center justify-center p-6">
          <div className="bg-surface border border-red-500/30 rounded-xl p-8 max-w-md w-full shadow-2xl text-center">
            <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
            <h2 className="text-lg font-bold text-white mb-2">Dashboard Display Error</h2>
            <p className="text-xs text-slate-400 mb-6 font-mono">
              {this.state.error?.message || 'An unexpected rendering error occurred.'}
            </p>
            <button
              onClick={() => {
                this.setState({ hasError: false });
                window.location.reload();
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold shadow-md transition-all"
            >
              <RotateCcw className="w-4 h-4" />
              Reload Dashboard
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export const DashboardContent: React.FC = () => {
  const {
    status,
    metrics,
    timeline,
    results,
    isLoading,
    isLiveBackend,
    isMockStepping,
    startSimulation,
    resetSimulation,
  } = useSimulation();

  const latestIteration = timeline.length > 0 ? timeline[timeline.length - 1] : undefined;

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col font-sans">
        <div className="flex-1 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          <span className="text-xs font-mono text-slate-400">Loading Building Operations Center...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col font-sans selection:bg-blue-500 selection:text-white">
      {/* 1. Header */}
      <Header status={status} isLiveBackend={isLiveBackend} />

      {/* Main Content Dashboard Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6">
        
        {/* 2. Simulation Controls */}
        <SimulationControls
          status={status}
          isMockStepping={isMockStepping}
          onStart={startSimulation}
          onReset={resetSimulation}
        />

        {/* 3. Metrics Cards (5 cards) */}
        <MetricsCards metrics={metrics} status={status} />

        {/* 4. AI Decision Panel (Core Agentic Component) */}
        <DecisionPanel latestIteration={latestIteration} />

        {/* 5. Results Summary (Conditionally rendered when complete) */}
        {status.state === 'complete' && results && (
          <ResultsSummary results={results} />
        )}

        {/* 6. Energy Analytics Charts (2x2 Grid) */}
        <EnergyCharts timeline={timeline} />

        {/* 7. Iteration Timeline Table */}
        <Timeline timeline={timeline} />
      </main>

      {/* 8. Footer */}
      <Footer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <DashboardContent />
    </ErrorBoundary>
  );
};

export default App;

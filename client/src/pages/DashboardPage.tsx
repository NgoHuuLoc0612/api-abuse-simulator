import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Zap, Shield, AlertTriangle, Play, Clock, TrendingUp, Radio } from 'lucide-react';
import { dashboardApi, scenariosApi } from '../lib/api';
import { useSimulatorStore } from '../stores/simulatorStore';
import { EventFeed } from '../components/panels/EventFeed';
import ReactECharts from 'echarts-for-react';
import { format } from 'date-fns';
import { Link } from 'react-router-dom';

function StatCard({
  label,
  value,
  icon: Icon,
  color,
  sub,
}: {
  label: string;
  value: string | number;
  icon: React.ElementType;
  color: string;
  sub?: string;
}) {
  return (
    <div className="metric-card">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-xs text-text-secondary uppercase tracking-wider font-terminal mb-2">{label}</div>
          <div className={`text-3xl font-terminal font-bold ${color}`}>{value}</div>
          {sub && <div className="text-xs text-text-dim font-terminal mt-1">{sub}</div>}
        </div>
        <div className={`p-2.5 rounded-lg border ${color.replace('text-', 'border-')}/20 bg-current/5`}>
          <Icon size={18} className={color} />
        </div>
      </div>
    </div>
  );
}

function ActiveScenarioRow({ state }: { state: import('@api-abuse/shared').ScenarioRunState }) {
  const statusColors: Record<string, string> = {
    running: 'text-accent-green', paused: 'text-accent-yellow',
    completed: 'text-accent-cyan', aborted: 'text-text-dim', error: 'text-accent-red', idle: 'text-text-dim',
  };
  const m = state.metrics;
  const rps = (Number(m?.requestsPerSecond) || 0).toFixed(1);
  const succ = ((Number(m?.successRate) || 0) * 100).toFixed(0);
  const lat = (Number(m?.avgResponseTimeMs) || 0).toFixed(0);
  const workers = Number(m?.activeWorkers) || 0;

  return (
    <div className="flex items-center justify-between px-4 py-2.5 border-b border-border-dim/50 hover:bg-surface-2/50 transition-colors">
      <div className="flex items-center gap-3">
        <span className={`status-dot ${state.status}`} />
        <div>
          <div className="font-terminal text-sm text-text-primary truncate max-w-[160px]">{state.scenarioId.substring(0, 8)}…</div>
          <div className={`font-terminal text-xs ${statusColors[state.status] ?? 'text-text-dim'}`}>{state.status}</div>
        </div>
      </div>
      <div className="flex items-center gap-6 font-terminal text-xs text-text-secondary">
        <div className="text-right">
          <div className="text-accent-cyan">{rps}</div>
          <div className="text-text-dim">rps</div>
        </div>
        <div className="text-right">
          <div className={Number(succ) < 50 ? 'text-accent-red' : 'text-accent-green'}>{succ}%</div>
          <div className="text-text-dim">success</div>
        </div>
        <div className="text-right">
          <div className="text-text-primary">{lat}</div>
          <div className="text-text-dim">ms avg</div>
        </div>
        <div className="text-right">
          <div className="text-accent-purple">{workers}</div>
          <div className="text-text-dim">workers</div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { data: stats, isLoading } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: dashboardApi.getStats,
    refetchInterval: 3000,
  });

  const { data: liveStates } = useQuery({
    queryKey: ['dashboard-live'],
    queryFn: dashboardApi.getLive,
    refetchInterval: 2000,
  });

  const { data: recentAlerts } = useQuery({
    queryKey: ['dashboard-alerts'],
    queryFn: dashboardApi.getRecentAlerts,
    refetchInterval: 5000,
  });

  const { data: scenariosData } = useQuery({
    queryKey: ['scenarios', 1, 5],
    queryFn: () => scenariosApi.list(1, 5),
  });

  const activeStates = (liveStates ?? []).filter(
    (s) => s.status === 'running' || s.status === 'paused'
  );

  const severityColor: Record<string, string> = {
    low: 'text-accent-green',
    medium: 'text-accent-yellow',
    high: 'text-accent-orange',
    critical: 'text-accent-red',
  };

  return (
    <div className="p-6 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-terminal font-bold text-text-primary flex items-center gap-2">
            <Activity size={20} className="text-accent-cyan" />
            Simulator Dashboard
          </h1>
          <p className="text-sm text-text-dim font-terminal mt-1">
            {format(new Date(), 'EEEE, MMMM d yyyy — HH:mm:ss')}
          </p>
        </div>
        <Link to="/scenarios/new" className="btn-primary">
          <Play size={12} />
          New Scenario
        </Link>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label="Active Scenarios"
          value={stats?.activeScenarios ?? 0}
          icon={Play}
          color="text-accent-cyan"
          sub={`${stats?.activeCampaigns ?? 0} campaigns`}
        />
        <StatCard
          label="Requests / sec"
          value={(stats?.requestsPerSecond ?? 0).toFixed(1)}
          icon={Zap}
          color="text-accent-green"
          sub={`${(stats?.totalRequestsToday ?? 0).toLocaleString()} total`}
        />
        <StatCard
          label="Avg Response"
          value={`${(stats?.avgResponseTime ?? 0).toFixed(0)}ms`}
          icon={Clock}
          color={(stats?.avgResponseTime ?? 0) > 2000 ? 'text-accent-red' : 'text-accent-cyan'}
          sub={`${((stats?.successRate ?? 0) * 100).toFixed(0)}% success`}
        />
        <StatCard
          label="Active Alerts"
          value={stats?.activeAlerts ?? 0}
          icon={AlertTriangle}
          color={(stats?.activeAlerts ?? 0) > 0 ? 'text-accent-red' : 'text-text-dim'}
          sub={`${((stats?.blockedRate ?? 0) * 100).toFixed(1)}% blocked`}
        />
      </div>

      {/* Main content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Active scenarios */}
        <div className="lg:col-span-2 panel">
          <div className="panel-header">
            <div className="flex items-center gap-2">
              <span className="font-terminal text-xs text-text-secondary uppercase tracking-wider">Active Scenarios</span>
              {activeStates.length > 0 && (
                <span className="w-2 h-2 rounded-full bg-accent-green animate-pulse" />
              )}
            </div>
            <Link to="/scenarios" className="text-xs font-terminal text-accent-cyan hover:underline">
              View all →
            </Link>
          </div>

          {activeStates.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Activity size={24} className="text-text-dim mb-3" />
              <p className="text-sm font-terminal text-text-dim">No active scenarios</p>
              <p className="text-xs text-text-dim mt-1">Start a scenario to see live metrics here</p>
              <Link to="/scenarios" className="btn-primary mt-4 text-xs">
                <Play size={11} /> Browse Scenarios
              </Link>
            </div>
          ) : (
            <div>
              {activeStates.map((state) => (
                <ActiveScenarioRow key={state.scenarioId} state={state} />
              ))}
            </div>
          )}
        </div>

        {/* Recent alerts */}
        <div className="panel">
          <div className="panel-header">
            <span className="font-terminal text-xs text-text-secondary uppercase tracking-wider">Recent Alerts</span>
            <Link to="/alerts" className="text-xs font-terminal text-accent-cyan hover:underline">View all →</Link>
          </div>
          {(recentAlerts ?? []).length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8">
              <Shield size={20} className="text-accent-green mb-2" />
              <p className="text-xs font-terminal text-text-dim">No recent alerts</p>
            </div>
          ) : (
            <div className="divide-y divide-border-dim/50">
              {(recentAlerts ?? []).slice(0, 6).map((alert) => (
                <div key={alert.id} className="px-4 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className={`font-terminal text-xs font-semibold ${severityColor[alert.severity]}`}>
                        {alert.ruleName}
                      </div>
                      <div className="text-[10px] text-text-dim font-terminal truncate mt-0.5">
                        {alert.message}
                      </div>
                    </div>
                    <div className="text-[10px] text-text-dim font-terminal shrink-0">
                      {format(new Date(alert.triggeredAt), 'HH:mm')}
                    </div>
                  </div>
                  {!alert.acknowledged && (
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-accent-red/10 text-accent-red border border-accent-red/20 font-terminal">
                      unacknowledged
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Event feed + Quick start */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <EventFeed maxHeight={320} />
        </div>

        {/* Quick start scenarios */}
        <div className="panel">
          <div className="panel-header">
            <span className="font-terminal text-xs text-text-secondary uppercase tracking-wider">Recent Scenarios</span>
          </div>
          <div className="divide-y divide-border-dim/50">
            {(scenariosData?.data ?? []).map((s) => (
              <Link
                key={s.id}
                to={`/scenarios/${s.id}`}
                className="flex items-center gap-3 px-4 py-2.5 hover:bg-surface-2 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-terminal text-xs text-text-primary truncate">{s.name}</div>
                  <div className="text-[10px] text-text-dim font-terminal">{s.attackType.replace(/_/g, ' ')}</div>
                </div>
                <span className={`attack-badge severity-${s.severity} shrink-0`}>{s.severity}</span>
              </Link>
            ))}
            {(scenariosData?.data ?? []).length === 0 && (
              <div className="px-4 py-6 text-center text-xs text-text-dim font-terminal">
                No scenarios yet. <Link to="/scenarios" className="text-accent-cyan">Create one →</Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

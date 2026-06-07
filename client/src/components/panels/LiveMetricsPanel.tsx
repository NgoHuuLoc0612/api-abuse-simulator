import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Zap, Clock, Shield, AlertTriangle, TrendingDown, Database, Users } from 'lucide-react';
import { scenariosApi } from '../../lib/api';
import { useSimulatorStore } from '../../stores/simulatorStore';
import { RpsLatencyChart, StatusCodeDonut, OutcomeAreaChart, WorkerHeatmap, BytesChart } from '../charts/MetricsCharts';
import type { ScenarioRunState, AggregatedMetrics } from '@api-abuse/shared';

// Safe number — never NaN/null/undefined
const n = (v: any, fallback = 0): number => {
  const x = Number(v);
  return isFinite(x) ? x : fallback;
};

// Safe percent string
const pct = (v: any) => `${(n(v) * 100).toFixed(1)}%`;

// Safe bytes formatter
const bytes = (v: any) => {
  const b = n(v);
  if (b > 1_048_576) return { val: (b / 1_048_576).toFixed(2), unit: 'MB' };
  if (b > 1024) return { val: (b / 1024).toFixed(1), unit: 'KB' };
  return { val: String(b), unit: 'B' };
};

function MetricStat({
  label, value, unit, icon: Icon, color = 'cyan', sub,
}: {
  label: string;
  value: string | number;
  unit?: string;
  icon: React.ElementType;
  color?: 'cyan' | 'green' | 'red' | 'orange' | 'purple' | 'yellow';
  sub?: string;
}) {
  const colorMap = {
    cyan:   'text-accent-cyan   border-accent-cyan/20',
    green:  'text-accent-green  border-accent-green/20',
    red:    'text-accent-red    border-accent-red/20',
    orange: 'text-accent-orange border-accent-orange/20',
    purple: 'text-accent-purple border-accent-purple/20',
    yellow: 'text-yellow-400    border-yellow-400/20',
  };
  const cls = colorMap[color];
  const textCls = cls.split(' ')[0];

  return (
    <div className="metric-card flex items-start gap-3">
      <div className={`p-2 rounded border ${cls} shrink-0`} style={{ background: 'rgba(255,255,255,0.03)' }}>
        <Icon size={14} className={textCls} />
      </div>
      <div className="min-w-0">
        <div className="text-xs text-text-secondary uppercase tracking-wider font-terminal mb-1">{label}</div>
        <div className={`text-xl font-terminal font-bold ${textCls}`}>
          {value}
          {unit && <span className="text-xs text-text-secondary ml-1">{unit}</span>}
        </div>
        {sub && <div className="text-xs text-text-dim font-terminal mt-0.5">{sub}</div>}
      </div>
    </div>
  );
}

interface LiveMetricsPanelProps {
  scenarioId: string;
  runState?: ScenarioRunState | null;
}

export function LiveMetricsPanel({ scenarioId, runState }: LiveMetricsPanelProps) {
  const { data: metricsData } = useQuery({
    queryKey: ['scenario-metrics', scenarioId],
    queryFn: () => scenariosApi.getMetrics(scenarioId, 60),
    refetchInterval: 5000,
    enabled: !!scenarioId,
  });

  const { data: statusDist } = useQuery({
    queryKey: ['status-dist', scenarioId],
    queryFn: () => scenariosApi.getStatusDistribution(scenarioId),
    refetchInterval: 10000,
    enabled: !!scenarioId,
  });

  const metrics = runState?.metrics;
  const metricsHistory: AggregatedMetrics[] = metricsData ?? [];

  // Safe metric values
  const rps         = n(metrics?.requestsPerSecond);
  const totalReqs   = n(metrics?.totalRequests);
  const avgLat      = n(metrics?.avgResponseTimeMs);
  const p99Lat      = n(metrics?.p99LatencyMs);
  const successRate = n(metrics?.successRate);
  const errorRate   = n(metrics?.errorRate);
  const blockedRate = n(metrics?.blockedRate);
  const activeW     = n(metrics?.activeWorkers);
  const transferred = metrics ? bytes(metrics.bytesTransferred) : { val: '0', unit: 'B' };
  const queueDepth  = n(metrics?.queueDepth);

  if (!metrics) {
    return (
      <div className="flex items-center justify-center h-48 text-text-dim font-terminal text-sm">
        <Activity size={16} className="mr-2 animate-pulse" />
        No active metrics — start the scenario to see live data
      </div>
    );
  }

  const workerData = (runState?.workers ?? [])
    .filter(Boolean)
    .map((w) => ({
      index: n(w.index),
      rps:   n(w.currentRps),
      errors: n(w.errorCount),
      status: w.status ?? 'idle',
    }));

  // Filter status distribution — remove null/undefined keys
  const safeStatusDist = statusDist
    ? Object.fromEntries(Object.entries(statusDist).filter(([k, v]) => k && v != null && Number(v) > 0))
    : null;
  const hasStatusDist = safeStatusDist && Object.keys(safeStatusDist).length > 0;

  return (
    <div className="space-y-4">
      {/* Row 1 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricStat
          label="Requests / sec" value={rps.toFixed(1)} icon={Zap} color="cyan"
          sub={`${totalReqs.toLocaleString()} total`}
        />
        <MetricStat
          label="Avg Latency" value={avgLat.toFixed(0)} unit="ms" icon={Clock}
          color={avgLat > 2000 ? 'red' : avgLat > 500 ? 'orange' : 'green'}
          sub={`P99: ${p99Lat.toFixed(0)}ms`}
        />
        <MetricStat
          label="Success Rate" value={pct(successRate)} icon={Shield}
          color={successRate < 0.5 ? 'red' : successRate < 0.8 ? 'orange' : 'green'}
          sub={`${pct(errorRate)} errors`}
        />
        <MetricStat
          label="Blocked Rate" value={pct(blockedRate)} icon={AlertTriangle}
          color={blockedRate > 0.3 ? 'red' : blockedRate > 0.1 ? 'orange' : 'cyan'}
          sub={`${activeW} workers`}
        />
      </div>

      {/* Row 2 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricStat
          label="Active Workers" value={activeW} icon={Users} color="purple"
        />
        <MetricStat
          label="Bytes Transferred" value={transferred.val} unit={transferred.unit}
          icon={Database} color="yellow"
        />
        <MetricStat
          label="Error Rate" value={pct(errorRate)} icon={TrendingDown}
          color={errorRate > 0.5 ? 'red' : errorRate > 0.2 ? 'orange' : 'green'}
        />
        <MetricStat
          label="Queue Depth" value={queueDepth} icon={Activity} color="cyan"
        />
      </div>

      {/* Charts */}
      {metricsHistory.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="panel">
            <div className="panel-header">
              <span className="font-terminal text-xs text-text-secondary uppercase tracking-wider">RPS & Latency</span>
            </div>
            <div className="p-2">
              <RpsLatencyChart metrics={metricsHistory} />
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <span className="font-terminal text-xs text-text-secondary uppercase tracking-wider">Outcome Distribution</span>
            </div>
            <div className="p-2">
              <OutcomeAreaChart metrics={metricsHistory} />
            </div>
          </div>

          {hasStatusDist && (
            <div className="panel">
              <div className="panel-header">
                <span className="font-terminal text-xs text-text-secondary uppercase tracking-wider">Status Codes</span>
              </div>
              <div className="p-2">
                <StatusCodeDonut distribution={safeStatusDist} />
              </div>
            </div>
          )}

          <div className="panel">
            <div className="panel-header">
              <span className="font-terminal text-xs text-text-secondary uppercase tracking-wider">Bytes Transferred</span>
            </div>
            <div className="p-2">
              <BytesChart metrics={metricsHistory} />
            </div>
          </div>
        </div>
      )}

      {/* Worker heatmap */}
      {workerData.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <span className="font-terminal text-xs text-text-secondary uppercase tracking-wider">
              Worker Activity ({workerData.length} workers)
            </span>
          </div>
          <div className="p-2">
            <WorkerHeatmap workerData={workerData} />
          </div>
        </div>
      )}
    </div>
  );
}

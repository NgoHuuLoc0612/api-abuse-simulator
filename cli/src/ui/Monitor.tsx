import React, { useState, useEffect, useCallback } from 'react';
import { Box, Text, useInput, useApp, Newline, Static } from 'ink';
import type { ScenarioRunState, DashboardStats } from '@api-abuse/shared';
import { api } from '../lib/apiClient.js';

// ── Micro-components ────────────────────────────────────────
function Badge({ color, children }: { color: string; children: React.ReactNode }) {
  return <Text color={color} bold> {children} </Text>;
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    running: 'greenBright', paused: 'yellow', completed: 'cyan',
    aborted: 'gray', error: 'red', idle: 'gray',
  };
  return <Text color={colors[status] ?? 'gray'}>{status === 'running' ? '● ' : '○ '}{status}</Text>;
}

function ProgressBar({
  value, max, width = 20, color = 'cyan',
}: { value: number; max: number; width?: number; color?: string }) {
  const filled = Math.round((value / Math.max(max, 1)) * width);
  const bar = '█'.repeat(Math.min(filled, width)) + '░'.repeat(Math.max(0, width - filled));
  return <Text color={color}>{bar}</Text>;
}

function Sparkline({ values, width = 20 }: { values: number[]; width?: number }) {
  const chars = '▁▂▃▄▅▆▇█';
  const recent = values.slice(-width);
  const max = Math.max(...recent, 1);
  const line = recent
    .map((v) => {
      const idx = Math.min(Math.floor((v / max) * (chars.length - 1)), chars.length - 1);
      return chars[idx];
    })
    .join('');
  return <Text color="cyan">{line.padEnd(width, '▁')}</Text>;
}

function Divider({ width = 60, label }: { width?: number; label?: string }) {
  if (label) {
    const line = '─'.repeat(Math.max(0, (width - label.length - 2) / 2));
    return <Text dimColor>{line} {label} {line}</Text>;
  }
  return <Text dimColor>{'─'.repeat(width)}</Text>;
}

// ── Metric card ──────────────────────────────────────────────
function MetricCard({
  label, value, unit, color = 'cyan', sub,
}: { label: string; value: string | number; unit?: string; color?: string; sub?: string }) {
  return (
    <Box flexDirection="column" marginRight={3}>
      <Text dimColor>{label.toUpperCase()}</Text>
      <Text color={color} bold>
        {value}
        {unit && <Text dimColor> {unit}</Text>}
      </Text>
      {sub && <Text dimColor>{sub}</Text>}
    </Box>
  );
}

// ── Worker row ───────────────────────────────────────────────
function WorkerRow({ worker }: { worker: ScenarioRunState['workers'][0] }) {
  const statusColors: Record<string, string> = {
    busy: 'greenBright', idle: 'yellow', error: 'red', stopped: 'gray',
  };
  return (
    <Box>
      <Text dimColor>{'  W'}{String(worker.index).padStart(2, '0')} </Text>
      <Text color={statusColors[worker.status] ?? 'gray'}>{worker.status.padEnd(8)}</Text>
      <Text color="cyan">{worker.currentRps.toFixed(1).padStart(6)} rps  </Text>
      <Text dimColor>{worker.requestCount.toLocaleString().padStart(8)} reqs  </Text>
      <Text color={worker.errorCount > 0 ? 'red' : 'green'}>
        {worker.errorCount} errs
      </Text>
      <ProgressBar value={worker.currentRps} max={20} width={12} color="cyan" />
    </Box>
  );
}

// ── Scenario panel ───────────────────────────────────────────
function ScenarioPanel({ state }: { state: ScenarioRunState }) {
  const m = state.metrics;
  const elapsed = state.startTime
    ? Math.floor((Date.now() - new Date(state.startTime).getTime()) / 1000)
    : 0;

  return (
    <Box flexDirection="column" borderStyle="round" borderColor="cyan" paddingX={1} marginBottom={1}>
      <Box justifyContent="space-between" marginBottom={1}>
        <Text bold color="white">Scenario: <Text color="cyan">{state.scenarioId.substring(0, 16)}…</Text></Text>
        <Box gap={2}>
          <StatusBadge status={state.status} />
          <Text dimColor>elapsed: <Text color="yellow">{elapsed}s</Text></Text>
        </Box>
      </Box>

      {/* Main metrics row */}
      <Box flexDirection="row" marginBottom={1}>
        <MetricCard label="Requests" value={m.totalRequests.toLocaleString()} color="white" sub={`${m.requestsPerSecond.toFixed(1)} rps`} />
        <MetricCard label="Success" value={`${(m.successRate * 100).toFixed(1)}%`} color={m.successRate > 0.7 ? 'green' : 'red'} />
        <MetricCard label="Errors" value={`${(m.errorRate * 100).toFixed(1)}%`} color={m.errorRate > 0.3 ? 'red' : 'yellow'} />
        <MetricCard label="Blocked" value={`${(m.blockedRate * 100).toFixed(1)}%`} color={m.blockedRate > 0.2 ? 'red' : 'cyan'} />
        <MetricCard label="Avg Lat" value={`${m.avgResponseTimeMs.toFixed(0)}ms`} color={m.avgResponseTimeMs > 2000 ? 'red' : 'cyan'} />
        <MetricCard label="P99 Lat" value={`${m.p99LatencyMs.toFixed(0)}ms`} color="magenta" />
        <MetricCard label="Workers" value={state.workers.filter((w) => w.status === 'busy').length} color="cyan" sub={`of ${state.workers.length}`} />
      </Box>

      {/* Workers detail (compact) */}
      {state.workers.length > 0 && state.workers.length <= 8 && (
        <Box flexDirection="column">
          <Divider label="workers" width={70} />
          {state.workers.slice(0, 8).map((w) => (
            <WorkerRow key={w.workerId} worker={w} />
          ))}
        </Box>
      )}
    </Box>
  );
}

// ── Dashboard stats ──────────────────────────────────────────
function DashboardRow({ stats }: { stats: DashboardStats }) {
  return (
    <Box borderStyle="single" borderColor="dim" paddingX={2} paddingY={0} marginBottom={1}>
      <Box gap={4}>
        <Text>Active: <Text color="greenBright" bold>{stats.activeScenarios}</Text> scenarios</Text>
        <Text>RPS: <Text color="yellow" bold>{stats.requestsPerSecond.toFixed(1)}</Text></Text>
        <Text>Avg Latency: <Text color="cyan" bold>{stats.avgResponseTime.toFixed(0)}ms</Text></Text>
        <Text>Success: <Text color={stats.successRate > 0.7 ? 'green' : 'red'} bold>{(stats.successRate * 100).toFixed(1)}%</Text></Text>
        <Text>Alerts: <Text color={stats.activeAlerts > 0 ? 'red' : 'green'} bold>{stats.activeAlerts}</Text></Text>
      </Box>
    </Box>
  );
}

// ── Main monitor TUI ─────────────────────────────────────────
interface MonitorProps {
  scenarioIds?: string[];
  refreshMs?: number;
}

export function Monitor({ scenarioIds, refreshMs = 1500 }: MonitorProps) {
  const { exit } = useApp();
  const [states, setStates] = useState<ScenarioRunState[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [paused, setPaused] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [events, setEvents] = useState<string[]>([]);

  const addEvent = useCallback((msg: string) => {
    const ts = new Date().toLocaleTimeString('en-US', { hour12: false });
    setEvents((prev) => [`[${ts}] ${msg}`, ...prev].slice(0, 20));
  }, []);

  const refresh = useCallback(async () => {
    if (paused) return;
    try {
      const [liveStates, dashStats] = await Promise.all([
        api.live(),
        api.stats(),
      ]);

      const filtered = scenarioIds?.length
        ? liveStates.filter((s) => scenarioIds.includes(s.scenarioId))
        : liveStates;

      setStates(filtered);
      setStats(dashStats);
      setTick((t) => t + 1);
    } catch (err: any) {
      setError(err.message);
    }
  }, [paused, scenarioIds]);

  useEffect(() => {
    refresh();
    const interval = setInterval(refresh, refreshMs);
    return () => clearInterval(interval);
  }, [refresh, refreshMs]);

  useInput((input, key) => {
    if (input === 'q' || (key.ctrl && input === 'c')) {
      exit();
    }
    if (input === 'p') setPaused((v) => !v);
    if (key.downArrow) setSelectedIdx((i) => Math.min(i + 1, states.length - 1));
    if (key.upArrow) setSelectedIdx((i) => Math.max(i - 1, 0));
    if (input === 's' && states[selectedIdx]) {
      const id = states[selectedIdx].scenarioId;
      const state = states[selectedIdx];
      if (state.status === 'running') {
        api.scenarios.pause(id).then(() => addEvent(`Paused: ${id.substring(0, 8)}`));
      } else if (state.status === 'paused') {
        api.scenarios.resume(id).then(() => addEvent(`Resumed: ${id.substring(0, 8)}`));
      }
    }
    if (input === 'x' && states[selectedIdx]) {
      const id = states[selectedIdx].scenarioId;
      api.scenarios.stop(id).then(() => addEvent(`Stopped: ${id.substring(0, 8)}`));
    }
  });

  const activeCount = states.filter((s) => s.status === 'running').length;

  return (
    <Box flexDirection="column" padding={1}>
      {/* Header bar */}
      <Box justifyContent="space-between" marginBottom={1}>
        <Text bold color="cyan">⚡ API Abuse Simulator</Text>
        <Box gap={3}>
          <Text dimColor>tick #{tick}</Text>
          <Text color={paused ? 'yellow' : 'green'}>{paused ? '⏸ PAUSED' : '▶ LIVE'}</Text>
          <Text dimColor>[q]uit [p]ause [s]top/resume [↑↓]select</Text>
        </Box>
      </Box>

      {/* Dashboard row */}
      {stats && <DashboardRow stats={stats} />}

      {/* Error */}
      {error && (
        <Box borderStyle="round" borderColor="red" paddingX={2} marginBottom={1}>
          <Text color="red">⚠ Connection error: {error}</Text>
        </Box>
      )}

      {/* Active scenarios */}
      {states.length === 0 ? (
        <Box borderStyle="round" borderColor="dim" paddingX={2} paddingY={1}>
          <Text dimColor>No active scenarios. Start one with: </Text>
          <Text color="cyan">aas scenario start &lt;id&gt;</Text>
        </Box>
      ) : (
        states.map((state, i) => (
          <Box key={state.scenarioId} flexDirection="column">
            {i === selectedIdx && (
              <Text color="yellow" dimColor>  ▶ selected</Text>
            )}
            <ScenarioPanel state={state} />
          </Box>
        ))
      )}

      {/* Event log */}
      {events.length > 0 && (
        <Box flexDirection="column" marginTop={1}>
          <Divider label="events" width={70} />
          {events.slice(0, 5).map((e, i) => (
            <Text key={i} dimColor color={e.includes('error') || e.includes('Error') ? 'red' : undefined}>
              {e}
            </Text>
          ))}
        </Box>
      )}
    </Box>
  );
}

// ── Simple scenario watcher ─────────────────────────────────
export function ScenarioWatcher({ scenarioId }: { scenarioId: string }) {
  return <Monitor scenarioIds={[scenarioId]} refreshMs={1000} />;
}

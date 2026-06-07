import React, { useRef, useEffect } from 'react';
import { Radio, Trash2 } from 'lucide-react';
import { useSimulatorStore } from '../../stores/simulatorStore';
import type { SimulatorEvent, EventType } from '@api-abuse/shared';

const EVENT_COLORS: Record<EventType, string> = {
  scenario_started: 'text-accent-green',
  scenario_paused: 'text-accent-yellow',
  scenario_resumed: 'text-accent-cyan',
  scenario_completed: 'text-accent-cyan',
  scenario_aborted: 'text-text-dim',
  request_sent: 'text-text-dim',
  request_completed: 'text-text-secondary',
  metrics_update: 'text-text-dim',
  alert_triggered: 'text-accent-red',
  alert_resolved: 'text-accent-green',
  worker_spawned: 'text-accent-purple',
  worker_died: 'text-text-dim',
  campaign_started: 'text-accent-green',
  campaign_completed: 'text-accent-cyan',
  rate_limit_detected: 'text-accent-orange',
  block_detected: 'text-accent-red',
  anomaly_detected: 'text-accent-red',
};

const EVENT_ICONS: Record<string, string> = {
  scenario_started: '▶',
  scenario_paused: '⏸',
  scenario_resumed: '▶',
  scenario_completed: '✓',
  scenario_aborted: '✗',
  request_sent: '→',
  request_completed: '←',
  metrics_update: '~',
  alert_triggered: '⚠',
  alert_resolved: '✓',
  worker_spawned: '+',
  worker_died: '-',
  campaign_started: '▶',
  campaign_completed: '✓',
  rate_limit_detected: '⊘',
  block_detected: '⊗',
  anomaly_detected: '!',
};

function formatEventData(event: SimulatorEvent): string {
  const d = event.data ?? {};
  switch (event.type) {
    case 'request_completed':
      return `${d.workerIndex !== undefined ? `[W${d.workerIndex}]` : ''} ${d.status ?? '?'} ${d.responseTimeMs ?? '?'}ms${d.blocked ? ' BLOCKED' : ''}${d.rateLimited ? ' RL' : ''}`;
    case 'metrics_update':
      return `rps=${Number((d as any).requestsPerSecond ?? 0).toFixed(1)} success=${(Number((d as any).successRate ?? 0) * 100).toFixed(0)}%`;
    case 'alert_triggered':
      return (d as any).message ?? 'Alert fired';
    case 'worker_spawned':
      return `Worker ${d.workerIndex} spawned`;
    case 'worker_died':
      return `Worker ${d.workerIndex} done — ${d.requestCount ?? 0} reqs, ${d.errorCount ?? 0} errors`;
    case 'rate_limit_detected':
      return `${d.status} on ${String(d.url ?? '').replace(/^https?:\/\/[^/]+/, '')}`;
    case 'block_detected':
      return `Status ${d.status}`;
    case 'scenario_started':
      return `${d.scenarioName ?? event.scenarioId}`;
    case 'scenario_completed':
      return `${event.scenarioId}`;
    default:
      return d && Object.keys(d).length > 0 ? JSON.stringify(d).substring(0, 80) : '';
  }
}

interface EventFeedProps {
  maxHeight?: number;
  filterScenarioId?: string;
}

export function EventFeed({ maxHeight = 400, filterScenarioId }: EventFeedProps) {
  const { events, clearEvents, sseConnected } = useSimulatorStore();
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [autoScroll, setAutoScroll] = React.useState(true);

  const filtered = filterScenarioId
    ? events.filter((e) => !e.scenarioId || e.scenarioId === filterScenarioId)
    : events;

  // Filter out noisy events
  const displayEvents = filtered.filter(
    (e) => e.type !== 'request_sent' && e.type !== 'request_completed'
  );

  useEffect(() => {
    if (autoScroll && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [displayEvents.length, autoScroll]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop <= el.clientHeight + 50;
    setAutoScroll(atBottom);
  };

  return (
    <div className="panel flex flex-col" style={{ maxHeight }}>
      <div className="panel-header shrink-0">
        <div className="flex items-center gap-2">
          <Radio size={12} className={sseConnected ? 'text-accent-green animate-pulse' : 'text-text-dim'} />
          <span className="font-terminal text-xs text-text-secondary uppercase tracking-wider">
            Event Stream
          </span>
          <span className="font-terminal text-[10px] text-text-dim">
            {sseConnected ? 'live' : 'disconnected'}
          </span>
          {displayEvents.length > 0 && (
            <span className="font-terminal text-[10px] text-text-dim">
              ({displayEvents.length})
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setAutoScroll(!autoScroll)}
            className={`font-terminal text-[10px] px-2 py-0.5 rounded border transition-colors ${
              autoScroll ? 'border-accent-cyan/40 text-accent-cyan' : 'border-border-dim text-text-dim'
            }`}
          >
            auto-scroll
          </button>
          <button
            onClick={clearEvents}
            className="p-1 rounded border border-border-dim text-text-dim hover:text-accent-red hover:border-accent-red/30 transition-colors"
          >
            <Trash2 size={11} />
          </button>
        </div>
      </div>

      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="overflow-y-auto flex-1 font-terminal"
        style={{ minHeight: 100 }}
      >
        {displayEvents.length === 0 ? (
          <div className="flex items-center justify-center h-16 text-text-dim text-xs">
            Waiting for events...
          </div>
        ) : (
          <div className="py-1">
            {[...displayEvents].reverse().map((event) => {
              const color = EVENT_COLORS[event.type] ?? 'text-text-secondary';
              const icon = EVENT_ICONS[event.type] ?? '·';
              const detail = formatEventData(event);
              const time = new Date(event.timestamp).toLocaleTimeString('en-US', {
                hour12: false,
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              });

              return (
                <div
                  key={event.id}
                  className={`flex items-start gap-2 px-3 py-0.5 hover:bg-surface-2 text-[11px] leading-5 ${color}`}
                >
                  <span className="text-text-dim shrink-0 tabular-nums">{time}</span>
                  <span className="shrink-0 w-3 text-center">{icon}</span>
                  <span className="text-text-dim shrink-0">{event.type.replace(/_/g, '·')}</span>
                  {detail && <span className="text-text-primary truncate">{detail}</span>}
                </div>
              );
            })}
          </div>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}

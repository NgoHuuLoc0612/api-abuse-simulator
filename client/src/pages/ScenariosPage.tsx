import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import * as Tabs from '@radix-ui/react-tabs';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import {
  Play, Pause, Square, Plus, Search, Trash2, Copy, Edit, RefreshCw,
  ChevronRight, Clock, Zap, Shield, Activity, ArrowLeft, Calendar,
} from 'lucide-react';
import { scenariosApi } from '../lib/api';
import { useSimulatorStore } from '../stores/simulatorStore';
import { ScenarioModal } from '../components/modals/ScenarioModal';
import { LiveMetricsPanel } from '../components/panels/LiveMetricsPanel';
import { RequestLogPanel } from '../components/panels/RequestLogPanel';
import { EventFeed } from '../components/panels/EventFeed';
import type { AttackScenario } from '@api-abuse/shared';
import { format } from 'date-fns';

const SEVERITY_ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

// ── Scenarios List ──────────────────────────────────────────
export function ScenariosListPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editScenario, setEditScenario] = useState<AttackScenario | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const { addToast } = useSimulatorStore();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();

  // Auto-open modal when redirected from /scenarios/new
  useEffect(() => {
    if ((location.state as any)?.openModal) {
      setModalOpen(true);
      // Clear the state so refreshing doesn't re-open
      navigate('/scenarios', { replace: true, state: {} });
    }
  }, [location.state]);

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['scenarios', page, search],
    queryFn: () => scenariosApi.list(page, 20, search || undefined),
    refetchInterval: 10000,
  });

  const startMutation = useMutation({
    mutationFn: scenariosApi.start,
    onSuccess: (_, id) => {
      addToast({ type: 'success', title: 'Scenario started' });
      queryClient.invalidateQueries({ queryKey: ['scenario-state'] });
    },
    onError: (err: Error) => addToast({ type: 'error', title: 'Start failed', description: err.message }),
  });

  const deleteMutation = useMutation({
    mutationFn: scenariosApi.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scenarios'] });
      addToast({ type: 'success', title: 'Scenario deleted' });
      setDeleteId(null);
    },
  });

  const dupMutation = useMutation({
    mutationFn: scenariosApi.duplicate,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scenarios'] });
      addToast({ type: 'success', title: 'Scenario duplicated' });
    },
  });

  const scenarios = data?.data ?? [];
  const meta = data?.meta;
  const { runStates } = useSimulatorStore();

  return (
    <div className="p-6 space-y-4 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-terminal font-bold text-text-primary flex items-center gap-2">
            <Activity size={20} className="text-accent-cyan" />
            Attack Scenarios
          </h1>
          <p className="text-xs text-text-dim font-terminal mt-1">
            {meta?.total ?? 0} scenarios configured
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => refetch()} className="btn-ghost">
            <RefreshCw size={12} />
          </button>
          <button onClick={() => { setEditScenario(null); setModalOpen(true); }} className="btn-primary">
            <Plus size={12} />
            New Scenario
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-dim" />
        <input
          className="input-field pl-9"
          placeholder="Search scenarios..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        />
      </div>

      {/* Table */}
      <div className="panel overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-text-dim font-terminal text-sm">
            <RefreshCw size={14} className="animate-spin mr-2" /> Loading...
          </div>
        ) : scenarios.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Activity size={32} className="text-text-dim mb-4" />
            <p className="font-terminal text-text-dim">No scenarios found</p>
            <button onClick={() => setModalOpen(true)} className="btn-primary mt-4">
              <Plus size={12} /> Create your first scenario
            </button>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Name</th>
                <th>Attack Type</th>
                <th>Target</th>
                <th>Severity</th>
                <th>Workers</th>
                <th>Updated</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {scenarios.map((scenario) => {
                const state = runStates[scenario.id];
                const isRunning = state?.status === 'running';
                const isPaused = state?.status === 'paused';

                return (
                  <tr key={scenario.id} className="group">
                    <td>
                      <span className={`status-dot ${state?.status ?? 'idle'}`} />
                    </td>
                    <td>
                      <Link
                        to={`/scenarios/${scenario.id}`}
                        className="font-terminal text-sm text-text-primary hover:text-accent-cyan transition-colors flex items-center gap-1"
                      >
                        {scenario.name}
                        <ChevronRight size={10} className="opacity-0 group-hover:opacity-100 transition-opacity text-accent-cyan" />
                      </Link>
                      {scenario.tags.length > 0 && (
                        <div className="flex gap-1 mt-0.5">
                          {scenario.tags.map((t) => (
                            <span key={t} className="text-[9px] px-1 rounded bg-surface-3 text-text-dim font-terminal">{t}</span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className="font-terminal text-xs text-accent-purple">
                        {scenario.attackType.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="font-terminal text-xs text-text-secondary max-w-[160px] truncate">
                      <span title={scenario.targetConfig.baseUrl + scenario.targetConfig.path}>
                        {scenario.targetConfig.baseUrl.replace(/^https?:\/\//, '')}
                        <span className="text-text-dim">{scenario.targetConfig.path}</span>
                      </span>
                    </td>
                    <td>
                      <span className={`attack-badge severity-${scenario.severity}`}>{scenario.severity}</span>
                    </td>
                    <td className="font-terminal text-xs text-text-secondary">
                      {scenario.attackConfig.concurrentWorkers}w @ {scenario.attackConfig.requestsPerSecond ?? '∞'}/s
                    </td>
                    <td className="font-terminal text-xs text-text-dim">
                      {format(new Date(scenario.updatedAt), 'MM/dd HH:mm')}
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        {!isRunning && !isPaused && (
                          <button
                            onClick={() => startMutation.mutate(scenario.id)}
                            className="p-1 rounded text-text-dim hover:text-accent-green hover:bg-accent-green/10 transition-colors"
                            title="Start"
                          >
                            <Play size={12} />
                          </button>
                        )}
                        {isRunning && (
                          <>
                            <button
                              onClick={() => scenariosApi.pause(scenario.id)}
                              className="p-1 rounded text-text-dim hover:text-accent-yellow hover:bg-accent-yellow/10 transition-colors"
                              title="Pause"
                            >
                              <Pause size={12} />
                            </button>
                            <button
                              onClick={() => scenariosApi.stop(scenario.id)}
                              className="p-1 rounded text-text-dim hover:text-accent-red hover:bg-accent-red/10 transition-colors"
                              title="Stop"
                            >
                              <Square size={12} />
                            </button>
                          </>
                        )}
                        {isPaused && (
                          <button
                            onClick={() => scenariosApi.resume(scenario.id)}
                            className="p-1 rounded text-text-dim hover:text-accent-green hover:bg-accent-green/10 transition-colors"
                            title="Resume"
                          >
                            <Play size={12} />
                          </button>
                        )}
                        <button
                          onClick={() => navigate(`/scenarios/${scenario.id}`)}
                          className="p-1 rounded text-text-dim hover:text-accent-cyan hover:bg-accent-cyan/10 transition-colors"
                          title="View details"
                        >
                          <Activity size={12} />
                        </button>
                        <button
                          onClick={() => { setEditScenario(scenario); setModalOpen(true); }}
                          className="p-1 rounded text-text-dim hover:text-text-primary hover:bg-surface-3 transition-colors"
                          title="Edit"
                        >
                          <Edit size={12} />
                        </button>
                        <button
                          onClick={() => dupMutation.mutate(scenario.id)}
                          className="p-1 rounded text-text-dim hover:text-text-primary hover:bg-surface-3 transition-colors"
                          title="Duplicate"
                        >
                          <Copy size={12} />
                        </button>
                        <button
                          onClick={() => setDeleteId(scenario.id)}
                          className="p-1 rounded text-text-dim hover:text-accent-red hover:bg-accent-red/10 transition-colors"
                          title="Delete"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {meta && meta.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <span className="font-terminal text-xs text-text-dim">
            {meta.total} scenarios • Page {meta.page}/{meta.totalPages}
          </span>
          <div className="flex gap-2">
            <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="btn-ghost disabled:opacity-30">← Prev</button>
            <button disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)} className="btn-ghost disabled:opacity-30">Next →</button>
          </div>
        </div>
      )}

      {/* Create/Edit Modal */}
      <ScenarioModal
        open={modalOpen}
        onOpenChange={(v) => { setModalOpen(v); if (!v) setEditScenario(null); }}
        scenario={editScenario}
      />

      {/* Delete Confirm */}
      <AlertDialog.Root open={!!deleteId} onOpenChange={(v) => !v && setDeleteId(null)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 bg-black/70 z-40" />
          <AlertDialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 bg-surface-1 border border-border-base rounded-xl p-6 w-96 shadow-2xl">
            <AlertDialog.Title className="font-terminal text-base font-semibold text-text-primary mb-2">
              Delete Scenario?
            </AlertDialog.Title>
            <AlertDialog.Description className="text-sm text-text-secondary mb-6 font-terminal">
              This will permanently delete the scenario and all its request logs. This action cannot be undone.
            </AlertDialog.Description>
            <div className="flex justify-end gap-3">
              <AlertDialog.Cancel className="btn-ghost">Cancel</AlertDialog.Cancel>
              <AlertDialog.Action
                onClick={() => deleteId && deleteMutation.mutate(deleteId)}
                className="btn-danger"
              >
                Delete
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </div>
  );
}

// ── Scenario Detail ─────────────────────────────────────────
export function ScenarioDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { runStates, addToast } = useSimulatorStore();
  const queryClient = useQueryClient();

  const { data: scenario, isLoading } = useQuery({
    queryKey: ['scenario', id],
    queryFn: () => scenariosApi.get(id!),
    enabled: !!id,
  });

  const { data: state, refetch: refetchState } = useQuery({
    queryKey: ['scenario-state', id],
    queryFn: () => scenariosApi.getState(id!),
    refetchInterval: 1000,
    enabled: !!id,
  });

  const liveState = runStates[id!] ?? state;

  const startMutation = useMutation({
    mutationFn: () => scenariosApi.start(id!),
    onError: (err: Error) => addToast({ type: 'error', title: 'Error', description: err.message }),
  });

  const stopMutation = useMutation({
    mutationFn: () => scenariosApi.stop(id!),
  });

  const pauseMutation = useMutation({
    mutationFn: () => scenariosApi.pause(id!),
  });

  const resumeMutation = useMutation({
    mutationFn: () => scenariosApi.resume(id!),
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64 text-text-dim font-terminal">
        <RefreshCw size={14} className="animate-spin mr-2" /> Loading...
      </div>
    );
  }

  if (!scenario) {
    return (
      <div className="p-6 text-center font-terminal text-text-dim">
        Scenario not found. <Link to="/scenarios" className="text-accent-cyan">Go back →</Link>
      </div>
    );
  }

  const isRunning = liveState?.status === 'running';
  const isPaused = liveState?.status === 'paused';

  return (
    <div className="p-6 space-y-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/scenarios')} className="p-1.5 rounded border border-border-dim text-text-dim hover:text-text-primary hover:border-border-bright transition-colors">
            <ArrowLeft size={13} />
          </button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-terminal font-bold text-text-primary">{scenario.name}</h1>
              <span className={`attack-badge severity-${scenario.severity}`}>{scenario.severity}</span>
              {liveState && <span className={`status-dot ${liveState.status}`} />}
            </div>
            <div className="flex items-center gap-4 mt-1 font-terminal text-xs text-text-dim">
              <span className="text-accent-purple">{scenario.attackType.replace(/_/g, ' ')}</span>
              <span>{scenario.targetConfig.method} {scenario.targetConfig.baseUrl}{scenario.targetConfig.path}</span>
              {scenario.schedule?.enabled && (
                <span className="flex items-center gap-1 text-accent-yellow">
                  <Calendar size={10} /> {scenario.schedule.cronExpression}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Control buttons */}
        <div className="flex items-center gap-2">
          {!isRunning && !isPaused && (
            <button
              onClick={() => startMutation.mutate()}
              disabled={startMutation.isPending}
              className="btn-success"
            >
              <Play size={13} />
              {startMutation.isPending ? 'Starting...' : 'Start Attack'}
            </button>
          )}
          {isRunning && (
            <>
              <button onClick={() => pauseMutation.mutate()} className="btn-ghost">
                <Pause size={13} /> Pause
              </button>
              <button onClick={() => stopMutation.mutate()} className="btn-danger">
                <Square size={13} /> Stop
              </button>
            </>
          )}
          {isPaused && (
            <>
              <button onClick={() => resumeMutation.mutate()} className="btn-success">
                <Play size={13} /> Resume
              </button>
              <button onClick={() => stopMutation.mutate()} className="btn-danger">
                <Square size={13} /> Stop
              </button>
            </>
          )}
        </div>
      </div>

      {/* Config overview */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 font-terminal text-xs">
        {[
          { label: 'Workers', value: scenario.attackConfig.concurrentWorkers },
          { label: 'Rate', value: `${scenario.attackConfig.requestsPerSecond ?? '∞'}/s` },
          { label: 'Duration', value: scenario.attackConfig.duration ? `${scenario.attackConfig.duration}s` : '∞' },
          { label: 'Jitter', value: `${((scenario.attackConfig.jitter ?? 0) * 100).toFixed(0)}%` },
          { label: 'Strategy', value: scenario.attackConfig.payloadStrategy },
        ].map(({ label, value }) => (
          <div key={label} className="panel px-3 py-2">
            <div className="text-text-dim uppercase tracking-wider text-[10px] mb-1">{label}</div>
            <div className="text-text-primary font-semibold">{value}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <Tabs.Root defaultValue="metrics">
        <Tabs.List className="flex border-b border-border-dim">
          {[
            { value: 'metrics', label: 'Live Metrics' },
            { value: 'requests', label: 'Request Log' },
            { value: 'events', label: 'Events' },
            { value: 'config', label: 'Config' },
          ].map((tab) => (
            <Tabs.Trigger
              key={tab.value}
              value={tab.value}
              className="font-terminal text-xs uppercase tracking-wider px-4 py-2.5 border-b-2 -mb-px transition-colors
                data-[state=active]:border-accent-cyan data-[state=active]:text-accent-cyan
                data-[state=inactive]:border-transparent data-[state=inactive]:text-text-dim
                data-[state=inactive]:hover:text-text-secondary"
            >
              {tab.label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <Tabs.Content value="metrics" className="pt-4">
          <LiveMetricsPanel scenarioId={scenario.id} runState={liveState} />
        </Tabs.Content>

        <Tabs.Content value="requests" className="pt-4">
          <div style={{ height: 600 }}>
            <RequestLogPanel scenarioId={scenario.id} />
          </div>
        </Tabs.Content>

        <Tabs.Content value="events" className="pt-4">
          <EventFeed maxHeight={500} filterScenarioId={scenario.id} />
        </Tabs.Content>

        <Tabs.Content value="config" className="pt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="panel">
              <div className="panel-header">
                <span className="font-terminal text-xs text-text-secondary uppercase tracking-wider">Target Config</span>
              </div>
              <pre className="p-4 text-xs font-terminal text-text-primary overflow-x-auto">
                {JSON.stringify(scenario.targetConfig, null, 2)}
              </pre>
            </div>
            <div className="panel">
              <div className="panel-header">
                <span className="font-terminal text-xs text-text-secondary uppercase tracking-wider">Attack Config</span>
              </div>
              <pre className="p-4 text-xs font-terminal text-text-primary overflow-x-auto">
                {JSON.stringify(scenario.attackConfig, null, 2)}
              </pre>
            </div>
          </div>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

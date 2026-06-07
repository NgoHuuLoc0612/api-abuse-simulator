import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as Tabs from '@radix-ui/react-tabs';
import { AlertTriangle, Bell, BellOff, Check, Plus, Trash2, RefreshCw, Shield } from 'lucide-react';
import { alertsApi, alertRulesApi } from '../lib/api';
import { useSimulatorStore } from '../stores/simulatorStore';
import { format } from 'date-fns';
import type { AlertRule } from '@api-abuse/shared';

const SEVERITY_COLORS = {
  low: 'severity-low',
  medium: 'severity-medium',
  high: 'severity-high',
  critical: 'severity-critical',
};

function AlertRuleForm({
  onSave,
  onCancel,
}: {
  onSave: (data: Partial<AlertRule>) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<Partial<AlertRule>>({
    name: '',
    metric: 'error_rate',
    operator: 'gt',
    threshold: 0.5,
    windowSeconds: 60,
    severity: 'medium',
    enabled: true,
    cooldownSeconds: 300,
    actions: [{ type: 'log', config: {} }],
  });

  return (
    <div className="panel p-4 space-y-3 border border-accent-cyan/20">
      <div className="font-terminal text-xs text-accent-cyan uppercase tracking-wider">New Alert Rule</div>
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label className="block text-xs text-text-dim mb-1">Rule Name *</label>
          <input className="input-field" placeholder="High error rate" value={form.name ?? ''} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        </div>
        <div>
          <label className="block text-xs text-text-dim mb-1">Metric</label>
          <select
            className="input-field"
            value={form.metric ?? 'error_rate'}
            onChange={(e) => setForm((f) => ({ ...f, metric: e.target.value as any }))}
          >
            <option value="error_rate">Error Rate</option>
            <option value="success_rate">Success Rate</option>
            <option value="blocked_rate">Blocked Rate</option>
            <option value="rate_limit_rate">Rate Limit Rate</option>
            <option value="requests_per_second">Requests/sec</option>
            <option value="response_time_p95">P95 Latency (ms)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-text-dim mb-1">Operator</label>
          <select className="input-field" value={form.operator ?? 'gt'} onChange={(e) => setForm((f) => ({ ...f, operator: e.target.value as any }))}>
            <option value="gt">Greater than (&gt;)</option>
            <option value="gte">Greater or equal (≥)</option>
            <option value="lt">Less than (&lt;)</option>
            <option value="lte">Less or equal (≤)</option>
            <option value="eq">Equal (=)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-text-dim mb-1">Threshold</label>
          <input type="number" step="0.01" className="input-field" value={form.threshold ?? 0.5} onChange={(e) => setForm((f) => ({ ...f, threshold: parseFloat(e.target.value) }))} />
        </div>
        <div>
          <label className="block text-xs text-text-dim mb-1">Window (seconds)</label>
          <input type="number" className="input-field" value={form.windowSeconds ?? 60} onChange={(e) => setForm((f) => ({ ...f, windowSeconds: parseInt(e.target.value) }))} />
        </div>
        <div>
          <label className="block text-xs text-text-dim mb-1">Severity</label>
          <select className="input-field" value={form.severity ?? 'medium'} onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value as any }))}>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
        </div>
        <div>
          <label className="block text-xs text-text-dim mb-1">Cooldown (seconds)</label>
          <input type="number" className="input-field" value={form.cooldownSeconds ?? 300} onChange={(e) => setForm((f) => ({ ...f, cooldownSeconds: parseInt(e.target.value) }))} />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn-ghost" onClick={onCancel}>Cancel</button>
        <button className="btn-primary" onClick={() => onSave(form)} disabled={!form.name}>Create Rule</button>
      </div>
    </div>
  );
}

export default function AlertsPage() {
  const [activeTab, setActiveTab] = useState('active');
  const [showRuleForm, setShowRuleForm] = useState(false);
  const { addToast } = useSimulatorStore();
  const queryClient = useQueryClient();

  const { data: alertsData, refetch: refetchAlerts } = useQuery({
    queryKey: ['alerts', activeTab === 'active'],
    queryFn: () => alertsApi.list(1, 100, activeTab === 'active'),
    refetchInterval: 5000,
  });

  const { data: rules, refetch: refetchRules } = useQuery({
    queryKey: ['alert-rules'],
    queryFn: alertRulesApi.list,
    refetchInterval: 30000,
  });

  const ackMutation = useMutation({
    mutationFn: alertsApi.acknowledge,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['alerts'] }); },
  });

  const resolveMutation = useMutation({
    mutationFn: alertsApi.resolve,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['alerts'] }); },
  });

  const createRuleMutation = useMutation({
    mutationFn: alertRulesApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alert-rules'] });
      addToast({ type: 'success', title: 'Alert rule created' });
      setShowRuleForm(false);
    },
    onError: (err: Error) => addToast({ type: 'error', title: 'Error', description: err.message }),
  });

  const deleteRuleMutation = useMutation({
    mutationFn: alertRulesApi.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['alert-rules'] });
      addToast({ type: 'success', title: 'Rule deleted' });
    },
  });

  const toggleRuleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
      alertRulesApi.update(id, { enabled }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['alert-rules'] }),
  });

  const alerts = alertsData?.data ?? [];
  const activeCount = alerts.filter((a) => !a.resolvedAt).length;

  return (
    <div className="p-6 space-y-4 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-terminal font-bold text-text-primary flex items-center gap-2">
            <AlertTriangle size={20} className="text-accent-red" />
            Alerts
          </h1>
          {activeCount > 0 && (
            <p className="text-xs font-terminal text-accent-red mt-1">{activeCount} active alert{activeCount !== 1 ? 's' : ''} require attention</p>
          )}
        </div>
        <button onClick={() => refetchAlerts()} className="btn-ghost">
          <RefreshCw size={12} />
        </button>
      </div>

      <Tabs.Root value={activeTab} onValueChange={setActiveTab}>
        <Tabs.List className="flex border-b border-border-dim">
          {[
            { value: 'active', label: 'Active Alerts' },
            { value: 'all', label: 'All Alerts' },
            { value: 'rules', label: 'Alert Rules' },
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
              {tab.value === 'active' && activeCount > 0 && (
                <span className="ml-1.5 text-[9px] px-1.5 py-0.5 rounded-full bg-accent-red/20 text-accent-red border border-accent-red/30">
                  {activeCount}
                </span>
              )}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        {/* Alerts List */}
        <Tabs.Content value="active" className="pt-4">
          <AlertsList
            alerts={alerts}
            onAcknowledge={(id) => ackMutation.mutate(id)}
            onResolve={(id) => resolveMutation.mutate(id)}
          />
        </Tabs.Content>

        <Tabs.Content value="all" className="pt-4">
          <AlertsList
            alerts={alerts}
            onAcknowledge={(id) => ackMutation.mutate(id)}
            onResolve={(id) => resolveMutation.mutate(id)}
          />
        </Tabs.Content>

        {/* Alert Rules */}
        <Tabs.Content value="rules" className="pt-4 space-y-4">
          <div className="flex justify-end">
            <button onClick={() => setShowRuleForm(true)} className="btn-primary">
              <Plus size={12} /> New Rule
            </button>
          </div>

          {showRuleForm && (
            <AlertRuleForm
              onSave={(data) => createRuleMutation.mutate(data as any)}
              onCancel={() => setShowRuleForm(false)}
            />
          )}

          <div className="panel overflow-hidden">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Active</th>
                  <th>Name</th>
                  <th>Condition</th>
                  <th>Window</th>
                  <th>Severity</th>
                  <th>Cooldown</th>
                  <th>Triggers</th>
                  <th>Last Fired</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(rules ?? []).map((rule) => (
                  <tr key={rule.id}>
                    <td>
                      <button
                        onClick={() => toggleRuleMutation.mutate({ id: rule.id, enabled: !rule.enabled })}
                        className={`w-8 h-4 rounded-full relative transition-colors ${rule.enabled ? 'bg-accent-green/30 border border-accent-green/50' : 'bg-border-base border border-border-base'}`}
                      >
                        <span className={`absolute top-0.5 w-3 h-3 rounded-full transition-all ${rule.enabled ? 'right-0.5 bg-accent-green' : 'left-0.5 bg-text-dim'}`} />
                      </button>
                    </td>
                    <td className="font-terminal text-sm text-text-primary">{rule.name}</td>
                    <td className="font-terminal text-xs text-text-secondary">
                      <span className="text-accent-purple">{rule.metric}</span>
                      {' '}<span className="text-text-dim">{rule.operator}</span>{' '}
                      <span className="text-accent-cyan">{rule.threshold}</span>
                    </td>
                    <td className="font-terminal text-xs text-text-dim">{rule.windowSeconds}s</td>
                    <td><span className={`attack-badge ${SEVERITY_COLORS[rule.severity]}`}>{rule.severity}</span></td>
                    <td className="font-terminal text-xs text-text-dim">{rule.cooldownSeconds}s</td>
                    <td className="font-terminal text-xs text-text-secondary">{rule.triggerCount}</td>
                    <td className="font-terminal text-xs text-text-dim">
                      {rule.lastTriggered ? format(new Date(rule.lastTriggered), 'MM/dd HH:mm') : '—'}
                    </td>
                    <td>
                      <button
                        onClick={() => deleteRuleMutation.mutate(rule.id)}
                        className="p-1 rounded text-text-dim hover:text-accent-red hover:bg-accent-red/10 transition-colors"
                      >
                        <Trash2 size={11} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

function AlertsList({
  alerts,
  onAcknowledge,
  onResolve,
}: {
  alerts: import('@api-abuse/shared').Alert[];
  onAcknowledge: (id: string) => void;
  onResolve: (id: string) => void;
}) {
  if (alerts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <Shield size={32} className="text-accent-green mb-4" />
        <p className="font-terminal text-text-dim">No alerts found</p>
        <p className="text-xs text-text-dim mt-1">All quiet on the western front</p>
      </div>
    );
  }

  return (
    <div className="panel overflow-hidden">
      <table className="data-table">
        <thead>
          <tr>
            <th>Severity</th>
            <th>Rule</th>
            <th>Message</th>
            <th>Value</th>
            <th>Scenario</th>
            <th>Fired At</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {alerts.map((alert) => (
            <tr key={alert.id} className={!alert.resolvedAt ? 'bg-accent-red/2' : ''}>
              <td>
                <span className={`attack-badge ${SEVERITY_COLORS[alert.severity]}`}>{alert.severity}</span>
              </td>
              <td className="font-terminal text-sm text-text-primary">{alert.ruleName}</td>
              <td className="font-terminal text-xs text-text-secondary max-w-[240px] truncate" title={alert.message}>
                {alert.message}
              </td>
              <td className="font-terminal text-xs text-accent-orange">
                {typeof alert.currentValue === 'number'
                  ? alert.currentValue > 1 ? alert.currentValue.toFixed(1) : `${(alert.currentValue * 100).toFixed(1)}%`
                  : alert.currentValue}
              </td>
              <td className="font-terminal text-xs text-text-dim">{alert.scenarioId?.substring(0, 8) ?? '—'}</td>
              <td className="font-terminal text-xs text-text-dim">
                {format(new Date(alert.triggeredAt), 'MM/dd HH:mm:ss')}
              </td>
              <td>
                {alert.resolvedAt ? (
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-accent-green/10 text-accent-green border border-accent-green/20 font-terminal">resolved</span>
                ) : alert.acknowledged ? (
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-accent-yellow/10 text-accent-yellow border border-accent-yellow/20 font-terminal">ack'd</span>
                ) : (
                  <span className="text-[9px] px-1.5 py-0.5 rounded bg-accent-red/10 text-accent-red border border-accent-red/20 font-terminal animate-pulse">active</span>
                )}
              </td>
              <td>
                <div className="flex gap-1">
                  {!alert.acknowledged && !alert.resolvedAt && (
                    <button
                      onClick={() => onAcknowledge(alert.id)}
                      className="p-1 rounded text-text-dim hover:text-accent-yellow hover:bg-accent-yellow/10 transition-colors"
                      title="Acknowledge"
                    >
                      <Bell size={11} />
                    </button>
                  )}
                  {!alert.resolvedAt && (
                    <button
                      onClick={() => onResolve(alert.id)}
                      className="p-1 rounded text-text-dim hover:text-accent-green hover:bg-accent-green/10 transition-colors"
                      title="Resolve"
                    >
                      <Check size={11} />
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

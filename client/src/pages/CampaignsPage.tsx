import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Play, Square, Plus, Trash2, RefreshCw, Target, Check } from 'lucide-react';
import { campaignsApi, scenariosApi } from '../lib/api';
import { useSimulatorStore } from '../stores/simulatorStore';
import { format } from 'date-fns';
import type { AttackScenario } from '@api-abuse/shared';

export default function CampaignsPage() {
  const [showForm, setShowForm] = useState(false);
  const { addToast } = useSimulatorStore();
  const queryClient = useQueryClient();

  const { data: campaignsData, isLoading } = useQuery({
    queryKey: ['campaigns'],
    queryFn: () => campaignsApi.list(1),
    refetchInterval: 5000,
  });

  const { data: scenariosData } = useQuery({
    queryKey: ['scenarios-all'],
    queryFn: () => scenariosApi.list(1, 100),
  });

  const createMutation = useMutation({
    mutationFn: campaignsApi.create,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['campaigns'] });
      addToast({ type: 'success', title: 'Campaign created' });
      setShowForm(false);
    },
    onError: (err: Error) => addToast({ type: 'error', title: 'Error', description: err.message }),
  });

  const startMutation = useMutation({
    mutationFn: campaignsApi.start,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['campaigns'] }); },
    onError: (err: Error) => addToast({ type: 'error', title: 'Error', description: err.message }),
  });

  const stopMutation = useMutation({
    mutationFn: campaignsApi.stop,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['campaigns'] }); },
  });

  const deleteMutation = useMutation({
    mutationFn: campaignsApi.delete,
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['campaigns'] }); addToast({ type: 'success', title: 'Campaign deleted' }); },
  });

  const campaigns = campaignsData?.data ?? [];
  const scenarios = scenariosData?.data ?? [];

  return (
    <div className="p-6 space-y-4 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-terminal font-bold text-text-primary flex items-center gap-2">
            <Target size={20} className="text-accent-purple" />
            Campaigns
          </h1>
          <p className="text-xs text-text-dim font-terminal mt-1">Orchestrate multiple scenarios together</p>
        </div>
        <button onClick={() => setShowForm(true)} className="btn-primary">
          <Plus size={12} /> New Campaign
        </button>
      </div>

      {showForm && (
        <CampaignForm
          scenarios={scenarios}
          onSave={(data) => createMutation.mutate(data as any)}
          onCancel={() => setShowForm(false)}
        />
      )}

      <div className="panel overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-text-dim font-terminal text-sm">
            <RefreshCw size={14} className="animate-spin mr-2" /> Loading...
          </div>
        ) : campaigns.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Target size={32} className="text-text-dim mb-4" />
            <p className="font-terminal text-text-dim">No campaigns yet</p>
            <button onClick={() => setShowForm(true)} className="btn-primary mt-4">
              <Plus size={12} /> Create Campaign
            </button>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Name</th>
                <th>Scenarios</th>
                <th>Total Reqs</th>
                <th>Success</th>
                <th>Blocked</th>
                <th>Started</th>
                <th>Duration</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((campaign) => {
                const isRunning = campaign.status === 'running';
                const duration = campaign.startTime && campaign.endTime
                  ? Math.round((new Date(campaign.endTime).getTime() - new Date(campaign.startTime).getTime()) / 1000)
                  : campaign.startTime && !campaign.endTime
                  ? Math.round((Date.now() - new Date(campaign.startTime).getTime()) / 1000)
                  : null;

                return (
                  <tr key={campaign.id}>
                    <td><span className={`status-dot ${campaign.status}`} /></td>
                    <td>
                      <div className="font-terminal text-sm text-text-primary">{campaign.name}</div>
                      <div className="font-terminal text-xs text-text-dim">{campaign.description}</div>
                    </td>
                    <td className="font-terminal text-xs text-accent-purple">
                      {(campaign.scenarios ?? []).length} scenario{(campaign.scenarios ?? []).length !== 1 ? 's' : ''}
                    </td>
                    <td className="font-terminal text-xs text-text-secondary">
                      {(campaign.totalRequests ?? 0).toLocaleString()}
                    </td>
                    <td className="font-terminal text-xs">
                      <span className={campaign.successfulRequests / (campaign.totalRequests || 1) > 0.5 ? 'text-accent-green' : 'text-accent-red'}>
                        {campaign.totalRequests > 0
                          ? `${((campaign.successfulRequests / campaign.totalRequests) * 100).toFixed(1)}%`
                          : '—'}
                      </span>
                    </td>
                    <td className="font-terminal text-xs text-accent-orange">
                      {campaign.totalRequests > 0
                        ? `${((campaign.blockedRequests / campaign.totalRequests) * 100).toFixed(1)}%`
                        : '—'}
                    </td>
                    <td className="font-terminal text-xs text-text-dim">
                      {campaign.startTime ? format(new Date(campaign.startTime), 'MM/dd HH:mm') : '—'}
                    </td>
                    <td className="font-terminal text-xs text-text-dim">
                      {duration !== null ? `${duration}s` : '—'}
                    </td>
                    <td>
                      <div className="flex gap-1">
                        {!isRunning && campaign.status !== 'running' && (
                          <button
                            onClick={() => startMutation.mutate(campaign.id)}
                            className="p-1 rounded text-text-dim hover:text-accent-green hover:bg-accent-green/10 transition-colors"
                            title="Start"
                          >
                            <Play size={12} />
                          </button>
                        )}
                        {isRunning && (
                          <button
                            onClick={() => stopMutation.mutate(campaign.id)}
                            className="p-1 rounded text-text-dim hover:text-accent-red hover:bg-accent-red/10 transition-colors"
                            title="Stop"
                          >
                            <Square size={12} />
                          </button>
                        )}
                        <button
                          onClick={() => deleteMutation.mutate(campaign.id)}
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
    </div>
  );
}

function CampaignForm({
  scenarios,
  onSave,
  onCancel,
}: {
  scenarios: AttackScenario[];
  onSave: (data: any) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const toggle = (id: string) =>
    setSelectedIds((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
    );

  return (
    <div className="panel p-4 space-y-4 border border-accent-purple/20">
      <div className="font-terminal text-xs text-accent-purple uppercase tracking-wider">New Campaign</div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-text-dim mb-1">Campaign Name *</label>
          <input className="input-field" placeholder="Full API stress test" value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="block text-xs text-text-dim mb-1">Description</label>
          <input className="input-field" placeholder="Optional description" value={description} onChange={(e) => setDescription(e.target.value)} />
        </div>
      </div>

      <div>
        <label className="block text-xs text-text-dim mb-2">
          Select Scenarios ({selectedIds.length} selected)
        </label>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
          {scenarios.map((s) => (
            <button
              key={s.id}
              onClick={() => toggle(s.id)}
              className={`flex items-center gap-2 px-3 py-2 rounded border text-left transition-colors ${
                selectedIds.includes(s.id)
                  ? 'border-accent-purple/50 bg-accent-purple/10'
                  : 'border-border-dim hover:border-border-base'
              }`}
            >
              <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${selectedIds.includes(s.id) ? 'border-accent-purple bg-accent-purple/20' : 'border-border-base'}`}>
                {selectedIds.includes(s.id) && <Check size={10} className="text-accent-purple" />}
              </div>
              <div className="min-w-0">
                <div className="font-terminal text-xs text-text-primary truncate">{s.name}</div>
                <div className="text-[10px] text-text-dim font-terminal">{s.attackType.replace(/_/g, ' ')}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <button className="btn-ghost" onClick={onCancel}>Cancel</button>
        <button
          className="btn-primary"
          disabled={!name || selectedIds.length === 0}
          onClick={() => onSave({ name, description, scenarios: selectedIds })}
        >
          Create Campaign
        </button>
      </div>
    </div>
  );
}

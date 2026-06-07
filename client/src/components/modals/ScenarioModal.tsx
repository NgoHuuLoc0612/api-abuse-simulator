import React, { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import * as Select from '@radix-ui/react-select';
import * as Switch from '@radix-ui/react-switch';
import * as Tabs from '@radix-ui/react-tabs';
import * as Slider from '@radix-ui/react-slider';
import { X, ChevronDown, ChevronUp, Check } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { scenariosApi } from '../../lib/api';
import type { AttackScenario, AttackType, HttpMethod, AuthType } from '@api-abuse/shared';
import { useSimulatorStore } from '../../stores/simulatorStore';

const ATTACK_TYPES: { value: AttackType; label: string; description: string; severity: string }[] = [
  { value: 'rate_limit_exhaustion', label: 'Rate Limit Exhaustion', description: 'Flood endpoint to trigger rate limiting', severity: 'high' },
  { value: 'credential_stuffing', label: 'Credential Stuffing', description: 'Try known username/password combos', severity: 'critical' },
  { value: 'sql_injection', label: 'SQL Injection', description: 'Inject SQL payloads into parameters', severity: 'critical' },
  { value: 'path_traversal', label: 'Path Traversal', description: 'Directory traversal attacks', severity: 'high' },
  { value: 'header_injection', label: 'Header Injection', description: 'Inject malicious HTTP headers', severity: 'high' },
  { value: 'payload_fuzzing', label: 'Payload Fuzzing', description: 'Send malformed/unexpected payloads', severity: 'medium' },
  { value: 'jwt_manipulation', label: 'JWT Manipulation', description: 'Test JWT validation weaknesses', severity: 'critical' },
  { value: 'xml_bomb', label: 'XML Bomb', description: 'Billion laughs / entity expansion attack', severity: 'high' },
  { value: 'slowloris', label: 'Slowloris', description: 'Keep connections open with slow sends', severity: 'high' },
  { value: 'distributed_flood', label: 'Distributed Flood', description: 'Spoof multiple source IPs', severity: 'high' },
  { value: 'replay_attack', label: 'Replay Attack', description: 'Replay captured requests', severity: 'medium' },
  { value: 'parameter_pollution', label: 'Parameter Pollution', description: 'Duplicate/conflicting parameters', severity: 'medium' },
  { value: 'business_logic_abuse', label: 'Business Logic Abuse', description: 'Exploit application logic flaws', severity: 'critical' },
  { value: 'scraping', label: 'Web Scraping', description: 'Simulate bot scraping activity', severity: 'medium' },
  { value: 'bot_simulation', label: 'Bot Simulation', description: 'Simulate automated bot traffic', severity: 'low' },
];

const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const AUTH_TYPES: { value: AuthType; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'bearer', label: 'Bearer Token' },
  { value: 'basic', label: 'Basic Auth' },
  { value: 'apikey', label: 'API Key' },
  { value: 'oauth2', label: 'OAuth2' },
];

const DEFAULT_FORM: Partial<AttackScenario> = {
  name: '',
  description: '',
  attackType: 'rate_limit_exhaustion',
  severity: 'medium',
  targetConfig: {
    baseUrl: 'https://httpbin.org',
    path: '/get',
    method: 'GET',
    headers: {},
    auth: { type: 'none' },
    timeout: 10000,
    followRedirects: true,
    verifySsl: true,
  },
  attackConfig: {
    concurrentWorkers: 5,
    requestsPerSecond: 10,
    duration: 60,
    payloadStrategy: 'random',
    jitter: 0.1,
  },
  tags: [],
};

interface ScenarioModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scenario?: AttackScenario | null;
}

function SelectItem({ value, children }: { value: string; children: React.ReactNode }) {
  return (
    <Select.Item
      value={value}
      className="relative flex items-center px-3 py-1.5 text-sm text-text-primary hover:bg-surface-3 cursor-pointer outline-none data-[highlighted]:bg-surface-3"
    >
      <Select.ItemIndicator className="absolute left-1">
        <Check size={10} className="text-accent-cyan" />
      </Select.ItemIndicator>
      <Select.ItemText>{children}</Select.ItemText>
    </Select.Item>
  );
}

function SelectRoot({
  value,
  onValueChange,
  placeholder,
  children,
}: {
  value: string;
  onValueChange: (v: string) => void;
  placeholder?: string;
  children: React.ReactNode;
}) {
  return (
    <Select.Root value={value} onValueChange={onValueChange}>
      <Select.Trigger className="input-field flex items-center justify-between">
        <Select.Value placeholder={placeholder} />
        <Select.Icon>
          <ChevronDown size={12} className="text-text-dim" />
        </Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content className="z-50 bg-surface-2 border border-border-base rounded-lg shadow-xl overflow-hidden">
          <Select.ScrollUpButton className="flex items-center justify-center py-1">
            <ChevronUp size={12} />
          </Select.ScrollUpButton>
          <Select.Viewport className="py-1 max-h-60 overflow-y-auto">
            {children}
          </Select.Viewport>
          <Select.ScrollDownButton className="flex items-center justify-center py-1">
            <ChevronDown size={12} />
          </Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}

export function ScenarioModal({ open, onOpenChange, scenario }: ScenarioModalProps) {
  const [form, setForm] = useState<typeof DEFAULT_FORM>(() => ({
    ...DEFAULT_FORM,
    ...scenario,
    targetConfig: { ...DEFAULT_FORM.targetConfig!, ...scenario?.targetConfig },
    attackConfig: { ...DEFAULT_FORM.attackConfig!, ...scenario?.attackConfig },
  }));
  const [activeTab, setActiveTab] = useState('target');
  const { addToast } = useSimulatorStore();
  const queryClient = useQueryClient();
  const isEdit = !!scenario;

  const mutation = useMutation({
    mutationFn: (data: typeof form) =>
      isEdit
        ? scenariosApi.update(scenario!.id, data as any)
        : scenariosApi.create(data as any),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['scenarios'] });
      addToast({ type: 'success', title: isEdit ? 'Scenario updated' : 'Scenario created' });
      onOpenChange(false);
    },
    onError: (err: Error) => {
      addToast({ type: 'error', title: 'Error', description: err.message });
    },
  });

  const setTarget = (key: string, value: unknown) =>
    setForm((f) => ({ ...f, targetConfig: { ...f.targetConfig!, [key]: value } }));
  const setAttack = (key: string, value: unknown) =>
    setForm((f) => ({ ...f, attackConfig: { ...f.attackConfig!, [key]: value } }));
  const setAuth = (key: string, value: unknown) =>
    setTarget('auth', { ...form.targetConfig?.auth, [key]: value });

  const selectedAttack = ATTACK_TYPES.find((t) => t.value === form.attackType);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col bg-surface-1 border border-border-base rounded-xl shadow-2xl">

          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-border-dim">
            <div>
              <Dialog.Title className="font-terminal text-base font-semibold text-text-primary">
                {isEdit ? 'Edit Scenario' : 'New Attack Scenario'}
              </Dialog.Title>
              <Dialog.Description className="sr-only">
                {isEdit ? 'Edit the attack scenario configuration' : 'Configure a new attack scenario including target, attack type, authentication and schedule'}
              </Dialog.Description>
              {selectedAttack && (
                <p className="text-xs text-text-dim font-terminal mt-0.5">{selectedAttack.description}</p>
              )}
            </div>
            <Dialog.Close className="p-1.5 rounded border border-border-dim text-text-dim hover:text-text-primary hover:border-border-bright transition-colors">
              <X size={14} />
            </Dialog.Close>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto">
            <Tabs.Root value={activeTab} onValueChange={setActiveTab}>
              <Tabs.List className="flex border-b border-border-dim px-5 bg-surface-0/50">
                {['target', 'attack', 'auth', 'schedule'].map((tab) => (
                  <Tabs.Trigger
                    key={tab}
                    value={tab}
                    className="font-terminal text-xs uppercase tracking-wider px-4 py-2.5 border-b-2 -mb-px transition-colors
                      data-[state=active]:border-accent-cyan data-[state=active]:text-accent-cyan
                      data-[state=inactive]:border-transparent data-[state=inactive]:text-text-dim
                      data-[state=inactive]:hover:text-text-secondary"
                  >
                    {tab}
                  </Tabs.Trigger>
                ))}
              </Tabs.List>

              {/* Basic / Target Tab */}
              <Tabs.Content value="target" className="p-5 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="block text-xs text-text-secondary uppercase tracking-wider mb-1.5">Scenario Name *</label>
                    <input
                      className="input-field"
                      placeholder="e.g. Login brute force"
                      value={form.name ?? ''}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-text-secondary uppercase tracking-wider mb-1.5">Description</label>
                    <textarea
                      className="input-field resize-none"
                      rows={2}
                      placeholder="What does this scenario test?"
                      value={form.description ?? ''}
                      onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs text-text-secondary uppercase tracking-wider mb-1.5">Attack Type *</label>
                    <SelectRoot
                      value={form.attackType ?? 'rate_limit_exhaustion'}
                      onValueChange={(v) => setForm((f) => ({ ...f, attackType: v as AttackType }))}
                    >
                      {ATTACK_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value}>
                          <span className="font-terminal">{t.label}</span>
                          <span className="text-text-dim ml-2 text-xs">[{t.severity}]</span>
                        </SelectItem>
                      ))}
                    </SelectRoot>
                  </div>
                  <div>
                    <label className="block text-xs text-text-secondary uppercase tracking-wider mb-1.5">Severity</label>
                    <SelectRoot
                      value={form.severity ?? 'medium'}
                      onValueChange={(v) => setForm((f) => ({ ...f, severity: v as any }))}
                    >
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="critical">Critical</SelectItem>
                    </SelectRoot>
                  </div>
                  <div>
                    <label className="block text-xs text-text-secondary uppercase tracking-wider mb-1.5">Tags (comma-separated)</label>
                    <input
                      className="input-field"
                      placeholder="owasp,api,auth"
                      value={(form.tags ?? []).join(',')}
                      onChange={(e) => setForm((f) => ({ ...f, tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) }))}
                    />
                  </div>
                </div>

                <div className="border-t border-border-dim pt-4">
                  <div className="text-xs text-text-secondary uppercase tracking-wider mb-3">Target Configuration</div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label className="block text-xs text-text-dim mb-1.5">Base URL *</label>
                      <input
                        className="input-field"
                        placeholder="https://api.example.com"
                        value={form.targetConfig?.baseUrl ?? ''}
                        onChange={(e) => setTarget('baseUrl', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-text-dim mb-1.5">Method</label>
                      <SelectRoot
                        value={form.targetConfig?.method ?? 'GET'}
                        onValueChange={(v) => setTarget('method', v)}
                      >
                        {HTTP_METHODS.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                      </SelectRoot>
                    </div>
                    <div className="col-span-3">
                      <label className="block text-xs text-text-dim mb-1.5">Path</label>
                      <input
                        className="input-field"
                        placeholder="/api/v1/login"
                        value={form.targetConfig?.path ?? '/'}
                        onChange={(e) => setTarget('path', e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              </Tabs.Content>

              {/* Attack Config Tab */}
              <Tabs.Content value="attack" className="p-5 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs text-text-secondary uppercase tracking-wider mb-1.5">
                      Concurrent Workers: <span className="text-accent-cyan">{form.attackConfig?.concurrentWorkers ?? 5}</span>
                    </label>
                    <Slider.Root
                      min={1} max={50} step={1}
                      value={[form.attackConfig?.concurrentWorkers ?? 5]}
                      onValueChange={([v]) => setAttack('concurrentWorkers', v)}
                      className="relative flex items-center w-full h-5"
                    >
                      <Slider.Track className="relative grow rounded-full h-1 bg-border-base">
                        <Slider.Range className="absolute rounded-full h-full bg-accent-cyan" />
                      </Slider.Track>
                      <Slider.Thumb className="block w-3 h-3 bg-accent-cyan rounded-full shadow-lg focus:outline-none" />
                    </Slider.Root>
                    <div className="flex justify-between text-[10px] text-text-dim font-terminal mt-1">
                      <span>1</span><span>50</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-text-secondary uppercase tracking-wider mb-1.5">
                      Requests/sec: <span className="text-accent-cyan">{form.attackConfig?.requestsPerSecond ?? '∞'}</span>
                    </label>
                    <Slider.Root
                      min={1} max={500} step={1}
                      value={[form.attackConfig?.requestsPerSecond ?? 50]}
                      onValueChange={([v]) => setAttack('requestsPerSecond', v)}
                      className="relative flex items-center w-full h-5"
                    >
                      <Slider.Track className="relative grow rounded-full h-1 bg-border-base">
                        <Slider.Range className="absolute rounded-full h-full bg-accent-green" />
                      </Slider.Track>
                      <Slider.Thumb className="block w-3 h-3 bg-accent-green rounded-full focus:outline-none" />
                    </Slider.Root>
                  </div>

                  <div>
                    <label className="block text-xs text-text-dim mb-1.5">Duration (seconds, 0=∞)</label>
                    <input
                      type="number"
                      className="input-field"
                      min={0}
                      value={form.attackConfig?.duration ?? 60}
                      onChange={(e) => setAttack('duration', parseInt(e.target.value) || 0)}
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-text-dim mb-1.5">Max Requests (0=∞)</label>
                    <input
                      type="number"
                      className="input-field"
                      min={0}
                      value={form.attackConfig?.maxRequests ?? 0}
                      onChange={(e) => setAttack('maxRequests', parseInt(e.target.value) || undefined)}
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-text-dim mb-1.5">Ramp-up seconds</label>
                    <input
                      type="number"
                      className="input-field"
                      min={0}
                      value={form.attackConfig?.rampUpSeconds ?? 0}
                      onChange={(e) => setAttack('rampUpSeconds', parseInt(e.target.value) || 0)}
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-text-dim mb-1.5">Worker delay (ms)</label>
                    <input
                      type="number"
                      className="input-field"
                      min={0}
                      value={form.attackConfig?.workerDelayMs ?? 0}
                      onChange={(e) => setAttack('workerDelayMs', parseInt(e.target.value) || 0)}
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-text-secondary uppercase tracking-wider mb-1.5">
                      Jitter: <span className="text-accent-cyan">{((form.attackConfig?.jitter ?? 0.1) * 100).toFixed(0)}%</span>
                    </label>
                    <Slider.Root
                      min={0} max={1} step={0.05}
                      value={[form.attackConfig?.jitter ?? 0.1]}
                      onValueChange={([v]) => setAttack('jitter', v)}
                      className="relative flex items-center w-full h-5"
                    >
                      <Slider.Track className="relative grow rounded-full h-1 bg-border-base">
                        <Slider.Range className="absolute rounded-full h-full bg-accent-purple" />
                      </Slider.Track>
                      <Slider.Thumb className="block w-3 h-3 bg-accent-purple rounded-full focus:outline-none" />
                    </Slider.Root>
                  </div>

                  <div>
                    <label className="block text-xs text-text-dim mb-1.5">Payload Strategy</label>
                    <SelectRoot
                      value={form.attackConfig?.payloadStrategy ?? 'random'}
                      onValueChange={(v) => setAttack('payloadStrategy', v)}
                    >
                      <SelectItem value="static">Static</SelectItem>
                      <SelectItem value="sequential">Sequential</SelectItem>
                      <SelectItem value="random">Random</SelectItem>
                      <SelectItem value="mutation">Mutation</SelectItem>
                      <SelectItem value="dictionary">Dictionary</SelectItem>
                      <SelectItem value="generative">Generative</SelectItem>
                    </SelectRoot>
                  </div>

                  <div className="col-span-2">
                    <label className="block text-xs text-text-dim mb-1.5">Timeout (ms)</label>
                    <input
                      type="number"
                      className="input-field"
                      value={form.targetConfig?.timeout ?? 10000}
                      onChange={(e) => setTarget('timeout', parseInt(e.target.value))}
                    />
                  </div>
                </div>
              </Tabs.Content>

              {/* Auth Tab */}
              <Tabs.Content value="auth" className="p-5 space-y-4">
                <div>
                  <label className="block text-xs text-text-secondary uppercase tracking-wider mb-1.5">Auth Type</label>
                  <SelectRoot
                    value={form.targetConfig?.auth?.type ?? 'none'}
                    onValueChange={(v) => setAuth('type', v)}
                  >
                    {AUTH_TYPES.map((a) => <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>)}
                  </SelectRoot>
                </div>

                {form.targetConfig?.auth?.type === 'bearer' && (
                  <div>
                    <label className="block text-xs text-text-dim mb-1.5">Bearer Token</label>
                    <input className="input-field" placeholder="eyJ..." value={form.targetConfig.auth.token ?? ''} onChange={(e) => setAuth('token', e.target.value)} />
                  </div>
                )}

                {form.targetConfig?.auth?.type === 'basic' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-text-dim mb-1.5">Username</label>
                      <input className="input-field" value={form.targetConfig.auth.username ?? ''} onChange={(e) => setAuth('username', e.target.value)} />
                    </div>
                    <div>
                      <label className="block text-xs text-text-dim mb-1.5">Password</label>
                      <input className="input-field" type="password" value={form.targetConfig.auth.password ?? ''} onChange={(e) => setAuth('password', e.target.value)} />
                    </div>
                  </div>
                )}

                {form.targetConfig?.auth?.type === 'apikey' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-text-dim mb-1.5">Header Name</label>
                      <input className="input-field" placeholder="X-API-Key" value={form.targetConfig.auth.apiKeyHeader ?? ''} onChange={(e) => setAuth('apiKeyHeader', e.target.value)} />
                    </div>
                    <div>
                      <label className="block text-xs text-text-dim mb-1.5">API Key Value</label>
                      <input className="input-field" value={form.targetConfig.auth.apiKeyValue ?? ''} onChange={(e) => setAuth('apiKeyValue', e.target.value)} />
                    </div>
                  </div>
                )}

                <div className="border-t border-border-dim pt-4">
                  <div className="text-xs text-text-secondary uppercase tracking-wider mb-3">Extra Headers</div>
                  <textarea
                    className="input-field font-terminal text-xs resize-none"
                    rows={4}
                    placeholder={'{\n  "X-Custom-Header": "value"\n}'}
                    value={JSON.stringify(form.targetConfig?.headers ?? {}, null, 2)}
                    onChange={(e) => {
                      try { setTarget('headers', JSON.parse(e.target.value)); } catch {}
                    }}
                  />
                </div>
              </Tabs.Content>

              {/* Schedule Tab */}
              <Tabs.Content value="schedule" className="p-5 space-y-4">
                <div className="flex items-center gap-3">
                  <Switch.Root
                    checked={form.schedule?.enabled ?? false}
                    onCheckedChange={(v) => setForm((f) => ({ ...f, schedule: { ...f.schedule, enabled: v } }))}
                    className="w-10 h-5 bg-border-base rounded-full relative data-[state=checked]:bg-accent-cyan/30 border border-border-base data-[state=checked]:border-accent-cyan/50 transition-colors"
                  >
                    <Switch.Thumb className="block w-3.5 h-3.5 bg-text-dim rounded-full absolute top-0.5 left-0.5 transition-transform data-[state=checked]:translate-x-5 data-[state=checked]:bg-accent-cyan" />
                  </Switch.Root>
                  <span className="font-terminal text-sm text-text-primary">Enable scheduling</span>
                </div>

                {form.schedule?.enabled && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs text-text-dim mb-1.5">Cron Expression</label>
                      <input
                        className="input-field"
                        placeholder="0 */6 * * * (every 6 hours)"
                        value={form.schedule?.cronExpression ?? ''}
                        onChange={(e) => setForm((f) => ({ ...f, schedule: { ...f.schedule!, cronExpression: e.target.value } }))}
                      />
                      <p className="text-[10px] text-text-dim font-terminal mt-1">
                        Supports: * * * * * * (sec min hour dom month dow)
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-text-dim mb-1.5">Timezone</label>
                        <input
                          className="input-field"
                          placeholder="America/New_York"
                          value={form.schedule?.timezone ?? ''}
                          onChange={(e) => setForm((f) => ({ ...f, schedule: { ...f.schedule!, timezone: e.target.value } }))}
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-text-dim mb-1.5">Max Runs (0=∞)</label>
                        <input
                          type="number"
                          className="input-field"
                          min={0}
                          value={form.schedule?.maxRuns ?? 0}
                          onChange={(e) => setForm((f) => ({ ...f, schedule: { ...f.schedule!, maxRuns: parseInt(e.target.value) || undefined } }))}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </Tabs.Content>
            </Tabs.Root>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-border-dim bg-surface-0/50">
            <Dialog.Close className="btn-ghost">Cancel</Dialog.Close>
            <button
              onClick={() => mutation.mutate(form)}
              disabled={mutation.isPending || !form.name || !form.targetConfig?.baseUrl}
              className="btn-primary"
            >
              {mutation.isPending ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Scenario'}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

import type {
  AttackScenario,
  Campaign,
  Alert,
  AlertRule,
  AggregatedMetrics,
  RequestRecord,
  DashboardStats,
  ScenarioRunState,
  Wordlist,
  ApiResponse,
} from '@api-abuse/shared';

let BASE_URL = process.env.AAS_SERVER_URL ?? 'http://localhost:3001';

export function setBaseUrl(url: string): void {
  BASE_URL = url.replace(/\/$/, '');
}

export function getBaseUrl(): string {
  return BASE_URL;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const { fetch } = await import('undici');
  const res = await (fetch as any)(`${BASE_URL}/api${path}`, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  });
  const body: ApiResponse<T> = await res.json();
  if (!res.ok || !body.success) {
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  return body.data as T;
}

export const api = {
  // Health
  health: () => req<{ status: string; version: string; db: string; uptime: number }>('/../../health').catch(() =>
    req<{ status: string; version: string; db: string; uptime: number }>('/../health')
  ),

  // Dashboard
  stats: () => req<DashboardStats>('/dashboard/stats'),
  live: () => req<ScenarioRunState[]>('/dashboard/live'),

  // Scenarios
  scenarios: {
    list: (page = 1, pageSize = 20, search?: string) =>
      fetch(`${BASE_URL}/api/scenarios?page=${page}&pageSize=${pageSize}${search ? `&search=${encodeURIComponent(search)}` : ''}`)
        .then((r) => r.json()) as Promise<{ success: boolean; data: AttackScenario[]; meta: any }>,
    get: (id: string) => req<AttackScenario>(`/scenarios/${id}`),
    create: (data: Partial<AttackScenario>) =>
      req<AttackScenario>('/scenarios', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: Partial<AttackScenario>) =>
      req<AttackScenario>(`/scenarios/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    delete: (id: string) => req(`/scenarios/${id}`, { method: 'DELETE' }),
    start: (id: string) => req(`/scenarios/${id}/start`, { method: 'POST' }),
    pause: (id: string) => req(`/scenarios/${id}/pause`, { method: 'POST' }),
    resume: (id: string) => req(`/scenarios/${id}/resume`, { method: 'POST' }),
    stop: (id: string) => req(`/scenarios/${id}/stop`, { method: 'POST' }),
    state: (id: string) => req<ScenarioRunState>(`/scenarios/${id}/state`),
    metrics: (id: string, limit = 30) =>
      req<AggregatedMetrics[]>(`/scenarios/${id}/metrics?limit=${limit}`),
    requests: (id: string, page = 1, pageSize = 20) =>
      fetch(`${BASE_URL}/api/scenarios/${id}/requests?page=${page}&pageSize=${pageSize}`)
        .then((r) => r.json()) as Promise<{ success: boolean; data: RequestRecord[]; meta: any }>,
  },

  // Campaigns
  campaigns: {
    list: () =>
      fetch(`${BASE_URL}/api/campaigns`).then((r) => r.json()) as Promise<{ success: boolean; data: Campaign[]; meta: any }>,
    get: (id: string) => req<Campaign>(`/campaigns/${id}`),
    create: (data: Partial<Campaign>) =>
      req<Campaign>('/campaigns', { method: 'POST', body: JSON.stringify(data) }),
    start: (id: string) => req(`/campaigns/${id}/start`, { method: 'POST' }),
    stop: (id: string) => req(`/campaigns/${id}/stop`, { method: 'POST' }),
    delete: (id: string) => req(`/campaigns/${id}`, { method: 'DELETE' }),
  },

  // Alerts
  alerts: {
    list: (onlyActive = false) =>
      fetch(`${BASE_URL}/api/alerts?active=${onlyActive}&pageSize=50`).then((r) => r.json()) as Promise<{ success: boolean; data: Alert[] }>,
    acknowledge: (id: string) => req(`/alerts/${id}/acknowledge`, { method: 'POST' }),
    resolve: (id: string) => req(`/alerts/${id}/resolve`, { method: 'POST' }),
  },

  // Alert rules
  alertRules: {
    list: () => req<AlertRule[]>('/alert-rules'),
    create: (data: Partial<AlertRule>) =>
      req<AlertRule>('/alert-rules', { method: 'POST', body: JSON.stringify(data) }),
    delete: (id: string) => req(`/alert-rules/${id}`, { method: 'DELETE' }),
    update: (id: string, data: Partial<AlertRule>) =>
      req<AlertRule>(`/alert-rules/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  },

  // Wordlists
  wordlists: {
    list: () => req<Wordlist[]>('/wordlists'),
  },
};

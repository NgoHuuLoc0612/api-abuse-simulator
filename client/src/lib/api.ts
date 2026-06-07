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
  PaginationMeta,
} from '@api-abuse/shared';

const BASE = '/api';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  });
  const body: ApiResponse<T> = await res.json();
  if (!res.ok || !body.success) {
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  return body.data as T;
}

// ── Scenarios ─────────────────────────────────────────────────
export const scenariosApi = {
  list: (page = 1, pageSize = 20, search?: string) =>
    fetch(`${BASE}/scenarios?page=${page}&pageSize=${pageSize}${search ? `&search=${encodeURIComponent(search)}` : ''}`)
      .then((r) => r.json()) as Promise<{ success: boolean; data: AttackScenario[]; meta: PaginationMeta }>,

  get: (id: string) => request<AttackScenario>(`/scenarios/${id}`),

  create: (data: Partial<AttackScenario>) =>
    request<AttackScenario>('/scenarios', { method: 'POST', body: JSON.stringify(data) }),

  update: (id: string, data: Partial<AttackScenario>) =>
    request<AttackScenario>(`/scenarios/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  delete: (id: string) => request(`/scenarios/${id}`, { method: 'DELETE' }),
  duplicate: (id: string) => request<AttackScenario>(`/scenarios/${id}/duplicate`, { method: 'POST' }),

  start: (id: string) => request(`/scenarios/${id}/start`, { method: 'POST' }),
  pause: (id: string) => request(`/scenarios/${id}/pause`, { method: 'POST' }),
  resume: (id: string) => request(`/scenarios/${id}/resume`, { method: 'POST' }),
  stop: (id: string) => request(`/scenarios/${id}/stop`, { method: 'POST' }),

  getState: (id: string) => request<ScenarioRunState>(`/scenarios/${id}/state`),

  getRequests: (id: string, page = 1, pageSize = 50) =>
    fetch(`${BASE}/scenarios/${id}/requests?page=${page}&pageSize=${pageSize}`)
      .then((r) => r.json()) as Promise<{ success: boolean; data: RequestRecord[]; meta: PaginationMeta }>,

  getMetrics: (id: string, limit = 60) =>
    request<AggregatedMetrics[]>(`/scenarios/${id}/metrics?limit=${limit}`),

  getStatusDistribution: (id: string) =>
    request<Record<string, number>>(`/scenarios/${id}/status-distribution`),

  purgeRequests: (id: string) => request(`/scenarios/${id}/requests`, { method: 'DELETE' }),
};

// ── Campaigns ─────────────────────────────────────────────────
export const campaignsApi = {
  list: (page = 1) =>
    fetch(`${BASE}/campaigns?page=${page}`)
      .then((r) => r.json()) as Promise<{ success: boolean; data: Campaign[]; meta: PaginationMeta }>,

  get: (id: string) => request<Campaign>(`/campaigns/${id}`),
  create: (data: Partial<Campaign>) =>
    request<Campaign>('/campaigns', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<Campaign>) =>
    request<Campaign>(`/campaigns/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) => request(`/campaigns/${id}`, { method: 'DELETE' }),
  start: (id: string) => request(`/campaigns/${id}/start`, { method: 'POST' }),
  stop: (id: string) => request(`/campaigns/${id}/stop`, { method: 'POST' }),
};

// ── Alert Rules ───────────────────────────────────────────────
export const alertRulesApi = {
  list: () => request<AlertRule[]>('/alert-rules'),
  get: (id: string) => request<AlertRule>(`/alert-rules/${id}`),
  create: (data: Partial<AlertRule>) =>
    request<AlertRule>('/alert-rules', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: Partial<AlertRule>) =>
    request<AlertRule>(`/alert-rules/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  delete: (id: string) => request(`/alert-rules/${id}`, { method: 'DELETE' }),
};

// ── Alerts ────────────────────────────────────────────────────
export const alertsApi = {
  list: (page = 1, pageSize = 50, onlyActive = false) =>
    fetch(`${BASE}/alerts?page=${page}&pageSize=${pageSize}&active=${onlyActive}`)
      .then((r) => r.json()) as Promise<{ success: boolean; data: Alert[]; meta: PaginationMeta }>,
  acknowledge: (id: string) => request(`/alerts/${id}/acknowledge`, { method: 'POST' }),
  resolve: (id: string) => request(`/alerts/${id}/resolve`, { method: 'POST' }),
};

// ── Wordlists ─────────────────────────────────────────────────
export const wordlistsApi = {
  list: () => request<Wordlist[]>('/wordlists'),
};

// ── Dashboard ─────────────────────────────────────────────────
export const dashboardApi = {
  getStats: () => request<DashboardStats>('/dashboard/stats'),
  getLive: () => request<ScenarioRunState[]>('/dashboard/live'),
  getRecentAlerts: () => request<Alert[]>('/dashboard/recent-alerts'),
};

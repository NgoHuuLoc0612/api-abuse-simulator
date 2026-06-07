// ============================================================
// CORE DOMAIN TYPES
// ============================================================

export type AttackType =
  | 'rate_limit_exhaustion'
  | 'credential_stuffing'
  | 'sql_injection'
  | 'path_traversal'
  | 'header_injection'
  | 'payload_fuzzing'
  | 'jwt_manipulation'
  | 'xml_bomb'
  | 'slowloris'
  | 'distributed_flood'
  | 'replay_attack'
  | 'parameter_pollution'
  | 'business_logic_abuse'
  | 'scraping'
  | 'bot_simulation';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export type AttackStatus = 'idle' | 'running' | 'paused' | 'completed' | 'aborted' | 'error';

export type SeverityLevel = 'low' | 'medium' | 'high' | 'critical';

export type AuthType = 'none' | 'bearer' | 'basic' | 'apikey' | 'oauth2' | 'custom';

// ============================================================
// CAMPAIGN TYPES
// ============================================================

export interface AttackScenario {
  id: string;
  name: string;
  description: string;
  attackType: AttackType;
  severity: SeverityLevel;
  targetConfig: TargetConfig;
  attackConfig: AttackConfig;
  schedule?: ScheduleConfig;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Campaign {
  id: string;
  name: string;
  description: string;
  scenarios: string[]; // scenario IDs
  status: AttackStatus;
  startTime?: string;
  endTime?: string;
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  blockedRequests: number;
  createdAt: string;
  updatedAt: string;
}

export interface TargetConfig {
  baseUrl: string;
  path: string;
  method: HttpMethod;
  headers: Record<string, string>;
  auth: AuthConfig;
  timeout: number;
  followRedirects: boolean;
  verifySsl: boolean;
}

export interface AuthConfig {
  type: AuthType;
  token?: string;
  username?: string;
  password?: string;
  apiKeyHeader?: string;
  apiKeyValue?: string;
  customHeaders?: Record<string, string>;
}

export interface AttackConfig {
  // Rate limiting
  requestsPerSecond?: number;
  burstSize?: number;
  rampUpSeconds?: number;
  duration?: number; // seconds, 0 = infinite
  maxRequests?: number;

  // Concurrency
  concurrentWorkers: number;
  workerDelayMs?: number;

  // Payload configuration
  payloadStrategy: PayloadStrategy;
  payloadTemplates?: PayloadTemplate[];
  wordlistId?: string;

  // Advanced
  jitter?: number; // 0-1, randomness in timing
  retryOnFailure?: boolean;
  retryCount?: number;
  proxyConfig?: ProxyConfig;

  // Attack-specific
  attackSpecific?: Record<string, unknown>;
}

export type PayloadStrategy =
  | 'static'
  | 'sequential'
  | 'random'
  | 'mutation'
  | 'dictionary'
  | 'generative';

export interface PayloadTemplate {
  id: string;
  name: string;
  type: 'body' | 'query' | 'headers' | 'path';
  template: string; // Handlebars-like template
  variables?: Record<string, VariableConfig>;
}

export interface VariableConfig {
  type: 'static' | 'random_string' | 'random_int' | 'uuid' | 'email' | 'ip' | 'wordlist' | 'regex';
  value?: string;
  min?: number;
  max?: number;
  pattern?: string;
  wordlistId?: string;
}

export interface ScheduleConfig {
  enabled: boolean;
  cronExpression?: string;
  timezone?: string;
  nextRun?: string;
  lastRun?: string;
  runCount?: number;
  maxRuns?: number;
}

export interface ProxyConfig {
  enabled: boolean;
  url: string;
  rotate: boolean;
  proxyList?: string[];
}

// ============================================================
// REQUEST & RESPONSE TRACKING
// ============================================================

export interface RequestRecord {
  id: string;
  campaignId?: string;
  scenarioId?: string;
  workerIndex: number;
  sequenceNumber: number;
  timestamp: string;
  method: HttpMethod;
  url: string;
  requestHeaders: Record<string, string>;
  requestBody?: string;
  responseStatus?: number;
  responseHeaders?: Record<string, string>;
  responseBody?: string;
  responseTimeMs: number;
  bytesSent: number;
  bytesReceived: number;
  error?: string;
  blocked: boolean;
  rateLimited: boolean;
  tags: string[];
}

export interface AggregatedMetrics {
  scenarioId: string;
  windowStart: string;
  windowEnd: string;
  totalRequests: number;
  successCount: number;
  errorCount: number;
  blockedCount: number;
  rateLimitedCount: number;
  avgResponseTimeMs: number;
  p50ResponseTimeMs: number;
  p95ResponseTimeMs: number;
  p99ResponseTimeMs: number;
  minResponseTimeMs: number;
  maxResponseTimeMs: number;
  requestsPerSecond: number;
  bytesTransferred: number;
  statusCodeDistribution: Record<string, number>;
  errorDistribution: Record<string, number>;
}

// ============================================================
// ALERT & DETECTION
// ============================================================

export interface AlertRule {
  id: string;
  name: string;
  description: string;
  metric: AlertMetric;
  operator: 'gt' | 'lt' | 'gte' | 'lte' | 'eq' | 'neq';
  threshold: number;
  windowSeconds: number;
  severity: SeverityLevel;
  enabled: boolean;
  actions: AlertAction[];
  cooldownSeconds: number;
  lastTriggered?: string;
  triggerCount: number;
}

export type AlertMetric =
  | 'error_rate'
  | 'response_time_p95'
  | 'requests_per_second'
  | 'blocked_rate'
  | 'rate_limit_rate'
  | 'success_rate';

export interface AlertAction {
  type: 'webhook' | 'log' | 'pause_scenario' | 'stop_campaign';
  config: Record<string, string>;
}

export interface Alert {
  id: string;
  ruleId: string;
  ruleName: string;
  scenarioId?: string;
  campaignId?: string;
  severity: SeverityLevel;
  message: string;
  metric: string;
  currentValue: number;
  threshold: number;
  triggeredAt: string;
  resolvedAt?: string;
  acknowledged: boolean;
}

// ============================================================
// WORDLIST & DICTIONARY
// ============================================================

export interface Wordlist {
  id: string;
  name: string;
  description: string;
  category: 'passwords' | 'usernames' | 'paths' | 'sqli' | 'xss' | 'custom';
  itemCount: number;
  filePath: string;
  createdAt: string;
}

// ============================================================
// REALTIME EVENTS (SSE / WebSocket)
// ============================================================

export type EventType =
  | 'scenario_started'
  | 'scenario_paused'
  | 'scenario_resumed'
  | 'scenario_completed'
  | 'scenario_aborted'
  | 'request_sent'
  | 'request_completed'
  | 'metrics_update'
  | 'alert_triggered'
  | 'alert_resolved'
  | 'worker_spawned'
  | 'worker_died'
  | 'campaign_started'
  | 'campaign_completed'
  | 'rate_limit_detected'
  | 'block_detected'
  | 'anomaly_detected';

export interface SimulatorEvent {
  id: string;
  type: EventType;
  scenarioId?: string;
  campaignId?: string;
  timestamp: string;
  data: Record<string, unknown>;
}

// ============================================================
// DASHBOARD / ANALYTICS
// ============================================================

export interface DashboardStats {
  activeCampaigns: number;
  activeScenarios: number;
  totalRequestsToday: number;
  requestsPerSecond: number;
  avgResponseTime: number;
  successRate: number;
  activeAlerts: number;
  blockedRate: number;
}

export interface TimeSeriesPoint {
  timestamp: string;
  value: number;
  label?: string;
}

export interface TimeSeriesData {
  metric: string;
  interval: string;
  points: TimeSeriesPoint[];
}

// ============================================================
// API RESPONSE WRAPPERS
// ============================================================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  pagination?: PaginationMeta;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface PaginatedRequest {
  page?: number;
  pageSize?: number;
  sort?: string;
  order?: 'asc' | 'desc';
  search?: string;
}

// ============================================================
// WORKER STATE
// ============================================================

export interface WorkerState {
  workerId: string;
  scenarioId: string;
  index: number;
  status: 'idle' | 'busy' | 'error' | 'stopped';
  requestCount: number;
  errorCount: number;
  lastRequestAt?: string;
  currentRps: number;
}

export interface ScenarioRunState {
  scenarioId: string;
  status: AttackStatus;
  startTime?: string;
  elapsedSeconds: number;
  workers: WorkerState[];
  metrics: LiveMetrics;
}

export interface LiveMetrics {
  totalRequests: number;
  requestsPerSecond: number;
  successRate: number;
  avgResponseTimeMs: number;
  activeWorkers: number;
  queueDepth: number;
  errorRate: number;
  blockedRate: number;
  p99LatencyMs: number;
  bytesTransferred: number;
}

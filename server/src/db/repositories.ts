import { getDb, SyncDb, saveDb } from './database';
import type {
  AttackScenario,
  Campaign,
  RequestRecord,
  AggregatedMetrics,
  AlertRule,
  Alert,
  Wordlist,
  PayloadTemplate,
  PaginationMeta,
} from '@api-abuse/shared';
import { v4 as uuidv4 } from 'uuid';

// ============================================================
// SCENARIOS
// ============================================================
export const ScenarioRepo = {
  list(page = 1, pageSize = 20, search?: string): { data: AttackScenario[]; meta: PaginationMeta } {
    const db = getDb();
    const offset = (page - 1) * pageSize;
    const where = search ? `WHERE name LIKE '%' || ? || '%' OR description LIKE '%' || ? || '%'` : '';
    const params = search ? [search, search] : [];

    const total = (db.prepare(`SELECT COUNT(*) as c FROM scenarios ${where}`).get(...params) as { c: number }).c;
    const rows = db.prepare(`SELECT * FROM scenarios ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`).all(...params, pageSize, offset) as any[];

    return {
      data: rows.map(deserializeScenario),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  },

  getById(id: string): AttackScenario | null {
    const row = getDb().prepare('SELECT * FROM scenarios WHERE id = ?').get(id) as any;
    return row ? deserializeScenario(row) : null;
  },

  create(scenario: Omit<AttackScenario, 'id' | 'createdAt' | 'updatedAt'>): AttackScenario {
    const db = getDb();
    const id = uuidv4();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO scenarios (id, name, description, attack_type, severity, target_config, attack_config, schedule_config, tags, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, scenario.name, scenario.description, scenario.attackType, scenario.severity,
      JSON.stringify(scenario.targetConfig), JSON.stringify(scenario.attackConfig),
      scenario.schedule ? JSON.stringify(scenario.schedule) : null,
      JSON.stringify(scenario.tags), now, now
    );
    saveDb();
    return ScenarioRepo.getById(id)!;
  },

  update(id: string, updates: Partial<AttackScenario>): AttackScenario | null {
    const db = getDb();
    const existing = ScenarioRepo.getById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE scenarios SET
        name = ?, description = ?, attack_type = ?, severity = ?,
        target_config = ?, attack_config = ?, schedule_config = ?, tags = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      updates.name ?? existing.name,
      updates.description ?? existing.description,
      updates.attackType ?? existing.attackType,
      updates.severity ?? existing.severity,
      JSON.stringify(updates.targetConfig ?? existing.targetConfig),
      JSON.stringify(updates.attackConfig ?? existing.attackConfig),
      (updates.schedule ?? existing.schedule) ? JSON.stringify(updates.schedule ?? existing.schedule) : null,
      JSON.stringify(updates.tags ?? existing.tags),
      now, id
    );
    saveDb();
    return ScenarioRepo.getById(id);
  },

  delete(id: string): boolean {
    const result = getDb().prepare('DELETE FROM scenarios WHERE id = ?').run(id);
    if (result.changes > 0) saveDb();
    return result.changes > 0;
  },
};

// ============================================================
// CAMPAIGNS
// ============================================================
export const CampaignRepo = {
  list(page = 1, pageSize = 20): { data: Campaign[]; meta: PaginationMeta } {
    const db = getDb();
    const offset = (page - 1) * pageSize;
    const total = (db.prepare('SELECT COUNT(*) as c FROM campaigns').get() as { c: number }).c;
    const rows = db.prepare('SELECT * FROM campaigns ORDER BY created_at DESC LIMIT ? OFFSET ?').all(pageSize, offset) as any[];
    return {
      data: rows.map(deserializeCampaign),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  },

  getById(id: string): Campaign | null {
    const row = getDb().prepare('SELECT * FROM campaigns WHERE id = ?').get(id) as any;
    return row ? deserializeCampaign(row) : null;
  },

  create(campaign: Omit<Campaign, 'id' | 'createdAt' | 'updatedAt'>): Campaign {
    const db = getDb();
    const id = uuidv4();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO campaigns (id, name, description, scenario_ids, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, campaign.name, campaign.description, JSON.stringify(campaign.scenarios), campaign.status, now, now);
    saveDb();
    return CampaignRepo.getById(id)!;
  },

  update(id: string, updates: Partial<Campaign>): Campaign | null {
    const db = getDb();
    const existing = CampaignRepo.getById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE campaigns SET
        name = ?, description = ?, scenario_ids = ?, status = ?,
        start_time = ?, end_time = ?,
        total_requests = ?, successful_requests = ?, failed_requests = ?, blocked_requests = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      updates.name ?? existing.name,
      updates.description ?? existing.description,
      JSON.stringify(updates.scenarios ?? existing.scenarios),
      updates.status ?? existing.status,
      updates.startTime ?? existing.startTime ?? null,
      updates.endTime ?? existing.endTime ?? null,
      updates.totalRequests ?? existing.totalRequests,
      updates.successfulRequests ?? existing.successfulRequests,
      updates.failedRequests ?? existing.failedRequests,
      updates.blockedRequests ?? existing.blockedRequests,
      now, id
    );
    saveDb();
    return CampaignRepo.getById(id);
  },

  delete(id: string): boolean {
    const result = getDb().prepare('DELETE FROM campaigns WHERE id = ?').run(id);
    if (result.changes > 0) saveDb();
    return result.changes > 0;
  },
};

// ============================================================
// REQUEST RECORDS
// ============================================================
export const RequestRepo = {
  insert(record: Omit<RequestRecord, 'id'>): RequestRecord {
    const db = getDb();
    const id = uuidv4();
    db.prepare(`
      INSERT INTO request_records (
        id, campaign_id, scenario_id, worker_index, sequence_number, timestamp,
        method, url, request_headers, request_body, response_status, response_headers,
        response_body, response_time_ms, bytes_sent, bytes_received, error, blocked,
        rate_limited, tags
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, record.campaignId ?? null, record.scenarioId ?? null,
      record.workerIndex, record.sequenceNumber, record.timestamp,
      record.method, record.url,
      JSON.stringify(record.requestHeaders), record.requestBody ?? null,
      record.responseStatus ?? null,
      record.responseHeaders ? JSON.stringify(record.responseHeaders) : null,
      record.responseBody ?? null,
      record.responseTimeMs, record.bytesSent, record.bytesReceived,
      record.error ?? null,
      record.blocked ? 1 : 0,
      record.rateLimited ? 1 : 0,
      JSON.stringify(record.tags)
    );
    return { ...record, id };
  },

  insertBatch(records: Omit<RequestRecord, 'id'>[]): void {
    const db = getDb();
    const stmt = db.prepare(`
      INSERT INTO request_records (
        id, campaign_id, scenario_id, worker_index, sequence_number, timestamp,
        method, url, request_headers, request_body, response_status, response_headers,
        response_body, response_time_ms, bytes_sent, bytes_received, error, blocked,
        rate_limited, tags
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMany = db.transaction((items: Omit<RequestRecord, 'id'>[]) => {
      for (const r of items) {
        stmt.run(
          uuidv4(), r.campaignId ?? null, r.scenarioId ?? null,
          r.workerIndex, r.sequenceNumber, r.timestamp,
          r.method, r.url, JSON.stringify(r.requestHeaders), r.requestBody ?? null,
          r.responseStatus ?? null,
          r.responseHeaders ? JSON.stringify(r.responseHeaders) : null,
          r.responseBody ?? null, r.responseTimeMs, r.bytesSent, r.bytesReceived,
          r.error ?? null, r.blocked ? 1 : 0, r.rateLimited ? 1 : 0, JSON.stringify(r.tags)
        );
      }
    });
    insertMany(records);
  },

  listByScenario(scenarioId: string, page = 1, pageSize = 50): { data: RequestRecord[]; meta: PaginationMeta } {
    const db = getDb();
    const offset = (page - 1) * pageSize;
    const total = (db.prepare('SELECT COUNT(*) as c FROM request_records WHERE scenario_id = ?').get(scenarioId) as { c: number }).c;
    const rows = db
      .prepare('SELECT * FROM request_records WHERE scenario_id = ? ORDER BY timestamp DESC LIMIT ? OFFSET ?')
      .all(scenarioId, pageSize, offset) as any[];
    return {
      data: rows.map(deserializeRequest),
      meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  },

  getRecentByScenario(scenarioId: string, limit = 100): RequestRecord[] {
    return (getDb()
      .prepare('SELECT * FROM request_records WHERE scenario_id = ? ORDER BY timestamp DESC LIMIT ?')
      .all(scenarioId, limit) as any[]).map(deserializeRequest);
  },

  getStatusDistribution(scenarioId: string): Record<string, number> {
    const rows = getDb()
      .prepare(`SELECT response_status, COUNT(*) as count FROM request_records WHERE scenario_id = ? GROUP BY response_status`)
      .all(scenarioId) as { response_status: number; count: number }[];
    const dist: Record<string, number> = {};
    for (const row of rows) {
      dist[String(row.response_status ?? 'error')] = row.count;
    }
    return dist;
  },

  purgeByScenario(scenarioId: string): number {
    return getDb().prepare('DELETE FROM request_records WHERE scenario_id = ?').run(scenarioId).changes;
  },

  pruneOlderThan(days: number): number {
    return getDb().prepare(
      `DELETE FROM request_records WHERE timestamp < datetime('now', '-' || ? || ' days')`
    ).run(days).changes;
  },

  countAll(): number {
    return (getDb().prepare('SELECT COUNT(*) as c FROM request_records').get() as { c: number }).c;
  },

  pruneGlobalOverflow(maxTotal: number, deleteChunk: number): number {
    const total = RequestRepo.countAll();
    if (total <= maxTotal) return 0;
    // Delete oldest records globally until we're under the limit
    return getDb().prepare(
      `DELETE FROM request_records WHERE id IN (
         SELECT id FROM request_records ORDER BY timestamp ASC LIMIT ?
       )`
    ).run(deleteChunk).changes;
  },
};

// ============================================================
// AGGREGATED METRICS
// ============================================================
export const MetricsRepo = {
  insert(metrics: Omit<AggregatedMetrics, 'id'>): void {
    getDb().prepare(`
      INSERT INTO aggregated_metrics (
        scenario_id, campaign_id, window_start, window_end,
        total_requests, success_count, error_count, blocked_count, rate_limited_count,
        avg_response_time_ms, p50_response_time_ms, p95_response_time_ms, p99_response_time_ms,
        min_response_time_ms, max_response_time_ms, requests_per_second, bytes_transferred,
        status_code_distribution, error_distribution
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      metrics.scenarioId, (metrics as any).campaignId ?? null,
      metrics.windowStart, metrics.windowEnd,
      metrics.totalRequests, metrics.successCount, metrics.errorCount,
      metrics.blockedCount, metrics.rateLimitedCount,
      metrics.avgResponseTimeMs, metrics.p50ResponseTimeMs,
      metrics.p95ResponseTimeMs, metrics.p99ResponseTimeMs,
      metrics.minResponseTimeMs, metrics.maxResponseTimeMs,
      metrics.requestsPerSecond, metrics.bytesTransferred,
      JSON.stringify(metrics.statusCodeDistribution),
      JSON.stringify(metrics.errorDistribution)
    );
  },

  getTimeSeries(scenarioId: string, fromTime: string, toTime: string): AggregatedMetrics[] {
    return (getDb().prepare(`
      SELECT * FROM aggregated_metrics
      WHERE scenario_id = ? AND window_start >= ? AND window_start <= ?
      ORDER BY window_start ASC
    `).all(scenarioId, fromTime, toTime) as any[]).map(deserializeMetrics);
  },

  getLatest(scenarioId: string, limit = 60): AggregatedMetrics[] {
    return (getDb().prepare(`
      SELECT * FROM aggregated_metrics
      WHERE scenario_id = ?
      ORDER BY window_start DESC
      LIMIT ?
    `).all(scenarioId, limit) as any[]).map(deserializeMetrics).reverse();
  },

  getGlobalStats(): { totalRequests: number; avgRps: number; avgSuccessRate: number } {
    const row = getDb().prepare(`
      SELECT
        SUM(total_requests) as total,
        AVG(requests_per_second) as avg_rps,
        AVG(CAST(success_count AS REAL) / NULLIF(total_requests, 0)) as avg_success_rate
      FROM aggregated_metrics
      WHERE window_start >= datetime('now', '-1 hour')
    `).get() as any;
    return {
      totalRequests: row?.total ?? 0,
      avgRps: row?.avg_rps ?? 0,
      avgSuccessRate: row?.avg_success_rate ?? 0,
    };
  },

  pruneOlderThan(days: number): number {
    return getDb().prepare(
      `DELETE FROM aggregated_metrics WHERE window_start < datetime('now', '-' || ? || ' days')`
    ).run(days).changes;
  },
};

// ============================================================
// ALERT RULES
// ============================================================
export const AlertRuleRepo = {
  list(): AlertRule[] {
    return (getDb().prepare('SELECT * FROM alert_rules ORDER BY severity DESC, name ASC').all() as any[]).map(deserializeAlertRule);
  },

  getById(id: string): AlertRule | null {
    const row = getDb().prepare('SELECT * FROM alert_rules WHERE id = ?').get(id) as any;
    return row ? deserializeAlertRule(row) : null;
  },

  create(rule: Omit<AlertRule, 'id' | 'triggerCount'>): AlertRule {
    const db = getDb();
    const id = uuidv4();
    db.prepare(`
      INSERT INTO alert_rules (id, name, description, metric, operator, threshold, window_seconds, severity, enabled, actions, cooldown_seconds)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, rule.name, rule.description, rule.metric, rule.operator, rule.threshold, rule.windowSeconds, rule.severity, rule.enabled ? 1 : 0, JSON.stringify(rule.actions), rule.cooldownSeconds);
    saveDb();
    return AlertRuleRepo.getById(id)!;
  },

  update(id: string, updates: Partial<AlertRule>): AlertRule | null {
    const existing = AlertRuleRepo.getById(id);
    if (!existing) return null;
    const merged = { ...existing, ...updates };
    getDb().prepare(`
      UPDATE alert_rules SET name=?, description=?, metric=?, operator=?, threshold=?, window_seconds=?,
        severity=?, enabled=?, actions=?, cooldown_seconds=?, last_triggered=?
      WHERE id=?
    `).run(merged.name, merged.description, merged.metric, merged.operator, merged.threshold, merged.windowSeconds, merged.severity, merged.enabled ? 1 : 0, JSON.stringify(merged.actions), merged.cooldownSeconds, merged.lastTriggered ?? null, id);
    saveDb();
    return AlertRuleRepo.getById(id);
  },

  delete(id: string): boolean {
    const result = getDb().prepare('DELETE FROM alert_rules WHERE id = ?').run(id);
    if (result.changes > 0) saveDb();
    return result.changes > 0;
  },

  recordTrigger(id: string): void {
    getDb().prepare(`UPDATE alert_rules SET last_triggered = datetime('now'), trigger_count = trigger_count + 1 WHERE id = ?`).run(id);
    saveDb();
  },
};

// ============================================================
// ALERTS
// ============================================================
export const AlertRepo = {
  list(page = 1, pageSize = 50, onlyActive = false): { data: Alert[]; meta: PaginationMeta } {
    const db = getDb();
    const offset = (page - 1) * pageSize;
    const where = onlyActive ? 'WHERE resolved_at IS NULL' : '';
    const total = (db.prepare(`SELECT COUNT(*) as c FROM alerts ${where}`).get() as { c: number }).c;
    const rows = db.prepare(`SELECT * FROM alerts ${where} ORDER BY triggered_at DESC LIMIT ? OFFSET ?`).all(pageSize, offset) as any[];
    return { data: rows.map(deserializeAlert), meta: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } };
  },

  create(alert: Omit<Alert, 'id' | 'triggeredAt' | 'acknowledged'>): Alert {
    const db = getDb();
    const id = uuidv4();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO alerts (id, rule_id, rule_name, scenario_id, campaign_id, severity, message, metric, current_value, threshold, triggered_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, alert.ruleId, alert.ruleName, alert.scenarioId ?? null, alert.campaignId ?? null, alert.severity, alert.message, alert.metric, alert.currentValue, alert.threshold, now);
    saveDb();
    return { ...alert, id, triggeredAt: now, acknowledged: false };
  },

  acknowledge(id: string): boolean {
    const result = getDb().prepare("UPDATE alerts SET acknowledged = 1 WHERE id = ?").run(id);
    if (result.changes > 0) saveDb();
    return result.changes > 0;
  },

  resolve(id: string): boolean {
    const result = getDb().prepare("UPDATE alerts SET resolved_at = datetime('now') WHERE id = ?").run(id);
    if (result.changes > 0) saveDb();
    return result.changes > 0;
  },

  getActiveCount(): number {
    return (getDb().prepare("SELECT COUNT(*) as c FROM alerts WHERE resolved_at IS NULL").get() as { c: number }).c;
  },
};

// ============================================================
// WORDLISTS
// ============================================================
export const WordlistRepo = {
  list(): Wordlist[] {
    return (getDb().prepare('SELECT * FROM wordlists ORDER BY category, name').all() as any[]).map(deserializeWordlist);
  },

  getById(id: string): Wordlist | null {
    const row = getDb().prepare('SELECT * FROM wordlists WHERE id = ?').get(id) as any;
    return row ? deserializeWordlist(row) : null;
  },

  create(wl: Omit<Wordlist, 'id' | 'createdAt'>): Wordlist {
    const id = uuidv4();
    const now = new Date().toISOString();
    getDb().prepare(`
      INSERT INTO wordlists (id, name, description, category, item_count, file_path, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, wl.name, wl.description, wl.category, wl.itemCount, wl.filePath, now);
    saveDb();
    return WordlistRepo.getById(id)!;
  },
};

// ============================================================
// PAYLOAD TEMPLATES
// ============================================================
export const PayloadTemplateRepo = {
  list(attackType?: string): PayloadTemplate[] {
    const db = getDb();
    const rows = attackType
      ? (db.prepare('SELECT * FROM payload_templates WHERE attack_type = ? OR attack_type IS NULL ORDER BY name').all(attackType) as any[])
      : (db.prepare('SELECT * FROM payload_templates ORDER BY name').all() as any[]);
    return rows.map(deserializePayloadTemplate);
  },

  getById(id: string): PayloadTemplate | null {
    const row = getDb().prepare('SELECT * FROM payload_templates WHERE id = ?').get(id) as any;
    return row ? deserializePayloadTemplate(row) : null;
  },

  create(tpl: Omit<PayloadTemplate, 'id'>): PayloadTemplate {
    const id = uuidv4();
    const now = new Date().toISOString();
    getDb().prepare(`
      INSERT INTO payload_templates (id, name, type, template, variables, tags, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, tpl.name, tpl.type, tpl.template, JSON.stringify(tpl.variables ?? {}), JSON.stringify([]), now);
    saveDb();
    return PayloadTemplateRepo.getById(id)!;
  },

  delete(id: string): boolean {
    const result = getDb().prepare('DELETE FROM payload_templates WHERE id = ?').run(id);
    if (result.changes > 0) saveDb();
    return result.changes > 0;
  },
};

// Safe JSON parse with fallback
function safeJsonParse<T>(val: any, fallback: T): T {
  if (val == null) return fallback;
  if (typeof val === 'object') return val as T; // sql.js may already parse it
  try { return JSON.parse(val) as T; } catch { return fallback; }
}

// ============================================================
// DESERIALIZERS
// ============================================================
function deserializeScenario(row: any): AttackScenario {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    attackType: row.attack_type,
    severity: row.severity,
    targetConfig: safeJsonParse(row.target_config, {} as any),
    attackConfig: safeJsonParse(row.attack_config, {} as any),
    schedule: row.schedule_config ? safeJsonParse(row.schedule_config, undefined as any) : undefined,
    tags: safeJsonParse(row.tags, []),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function deserializeCampaign(row: any): Campaign {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    scenarios: safeJsonParse(row.scenario_ids, []),
    status: row.status,
    startTime: row.start_time ?? undefined,
    endTime: row.end_time ?? undefined,
    totalRequests: row.total_requests ?? 0,
    successfulRequests: row.successful_requests ?? 0,
    failedRequests: row.failed_requests ?? 0,
    blockedRequests: row.blocked_requests ?? 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function deserializeRequest(row: any): RequestRecord {
  return {
    id: row.id,
    campaignId: row.campaign_id ?? undefined,
    scenarioId: row.scenario_id ?? undefined,
    workerIndex: row.worker_index ?? 0,
    sequenceNumber: row.sequence_number ?? 0,
    timestamp: row.timestamp,
    method: row.method,
    url: row.url,
    requestHeaders: safeJsonParse(row.request_headers, {}),
    requestBody: row.request_body ?? undefined,
    responseStatus: row.response_status ?? undefined,
    responseHeaders: row.response_headers ? safeJsonParse(row.response_headers, {}) : undefined,
    responseBody: row.response_body ?? undefined,
    responseTimeMs: row.response_time_ms ?? 0,
    bytesSent: row.bytes_sent ?? 0,
    bytesReceived: row.bytes_received ?? 0,
    error: row.error ?? undefined,
    blocked: row.blocked === 1,
    rateLimited: row.rate_limited === 1,
    tags: safeJsonParse(row.tags, []),
  };
}

function deserializeMetrics(row: any): AggregatedMetrics {
  return {
    scenarioId: row.scenario_id,
    windowStart: row.window_start,
    windowEnd: row.window_end,
    totalRequests: row.total_requests ?? 0,
    successCount: row.success_count ?? 0,
    errorCount: row.error_count ?? 0,
    blockedCount: row.blocked_count ?? 0,
    rateLimitedCount: row.rate_limited_count ?? 0,
    avgResponseTimeMs: row.avg_response_time_ms ?? 0,
    p50ResponseTimeMs: row.p50_response_time_ms ?? 0,
    p95ResponseTimeMs: row.p95_response_time_ms ?? 0,
    p99ResponseTimeMs: row.p99_response_time_ms ?? 0,
    minResponseTimeMs: row.min_response_time_ms ?? 0,
    maxResponseTimeMs: row.max_response_time_ms ?? 0,
    requestsPerSecond: row.requests_per_second ?? 0,
    bytesTransferred: row.bytes_transferred ?? 0,
    statusCodeDistribution: safeJsonParse(row.status_code_distribution, {}),
    errorDistribution: safeJsonParse(row.error_distribution, {}),
  };
}

function deserializeAlertRule(row: any): AlertRule {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    metric: row.metric,
    operator: row.operator,
    threshold: row.threshold ?? 0,
    windowSeconds: row.window_seconds ?? 60,
    severity: row.severity,
    enabled: row.enabled === 1,
    actions: safeJsonParse(row.actions, []),
    cooldownSeconds: row.cooldown_seconds ?? 300,
    lastTriggered: row.last_triggered ?? undefined,
    triggerCount: row.trigger_count ?? 0,
  };
}

function deserializeAlert(row: any): Alert {
  return {
    id: row.id,
    ruleId: row.rule_id,
    ruleName: row.rule_name,
    scenarioId: row.scenario_id ?? undefined,
    campaignId: row.campaign_id ?? undefined,
    severity: row.severity,
    message: row.message,
    metric: row.metric,
    currentValue: row.current_value ?? 0,
    threshold: row.threshold ?? 0,
    triggeredAt: row.triggered_at,
    resolvedAt: row.resolved_at ?? undefined,
    acknowledged: row.acknowledged === 1,
  };
}

function deserializeWordlist(row: any): Wordlist {
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    category: row.category,
    itemCount: row.item_count ?? 0,
    filePath: row.file_path,
    createdAt: row.created_at,
  };
}

function deserializePayloadTemplate(row: any): PayloadTemplate {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    template: row.template,
    variables: safeJsonParse(row.variables, {}),
  };
}

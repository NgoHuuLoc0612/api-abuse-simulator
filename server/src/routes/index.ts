import { Router, Request, Response } from 'express';
import { CampaignRepo, AlertRuleRepo, AlertRepo, WordlistRepo, MetricsRepo, PayloadTemplateRepo } from '../db/repositories';
import { campaignRunner } from '../services/campaignRunner';
import { scenarioRunner } from '../services/engine';
import { eventBus } from '../events/eventBus';
import { v4 as uuidv4 } from 'uuid';

// ============================================================
// CAMPAIGNS
// ============================================================
export const campaignRouter = Router();

campaignRouter.get('/', (req, res) => {
  const page = parseInt(req.query.page as string) || 1;
  const pageSize = parseInt(req.query.pageSize as string) || 20;
  const result = CampaignRepo.list(page, pageSize);
  res.json({ success: true, ...result });
});

campaignRouter.get('/:id', (req, res) => {
  const campaign = CampaignRepo.getById(req.params.id);
  if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found' });
  return res.json({ success: true, data: campaign });
});

campaignRouter.post('/', (req, res) => {
  const { name, description = '', scenarios = [] } = req.body;
  if (!name) return res.status(400).json({ success: false, error: 'Name required' });
  const campaign = CampaignRepo.create({ name, description, scenarios, status: 'idle', totalRequests: 0, successfulRequests: 0, failedRequests: 0, blockedRequests: 0 });
  return res.status(201).json({ success: true, data: campaign });
});

campaignRouter.put('/:id', (req, res) => {
  const campaign = CampaignRepo.update(req.params.id, req.body);
  if (!campaign) return res.status(404).json({ success: false, error: 'Campaign not found' });
  return res.json({ success: true, data: campaign });
});

campaignRouter.delete('/:id', (req, res) => {
  campaignRunner.stop(req.params.id);
  const deleted = CampaignRepo.delete(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: 'Campaign not found' });
  return res.json({ success: true });
});

campaignRouter.post('/:id/start', async (req, res) => {
  // Validate campaign exists before firing off the runner
  const existing = CampaignRepo.getById(req.params.id);
  if (!existing) return res.status(404).json({ success: false, error: 'Campaign not found' });

  if (campaignRunner.isActive(req.params.id)) {
    return res.status(409).json({ success: false, error: 'Campaign already running' });
  }
  // Fire-and-forget — errors are logged but don't affect the 202 response
  campaignRunner.start(req.params.id).catch((err) => {
    console.error('[campaignRunner] unhandled error for campaign', req.params.id, err);
  });
  return res.json({ success: true, message: 'Campaign started' });
});

campaignRouter.post('/:id/stop', (req, res) => {
  campaignRunner.stop(req.params.id);
  return res.json({ success: true, message: 'Campaign stopped' });
});

// ============================================================
// ALERT RULES
// ============================================================
export const alertRuleRouter = Router();

alertRuleRouter.get('/', (req, res) => {
  res.json({ success: true, data: AlertRuleRepo.list() });
});

alertRuleRouter.get('/:id', (req, res) => {
  const rule = AlertRuleRepo.getById(req.params.id);
  if (!rule) return res.status(404).json({ success: false, error: 'Rule not found' });
  return res.json({ success: true, data: rule });
});

alertRuleRouter.post('/', (req, res) => {
  const { name, description = '', metric, operator, threshold, windowSeconds = 60, severity = 'medium', enabled = true, actions = [], cooldownSeconds = 300 } = req.body;
  if (!name || !metric || !operator || threshold === undefined) {
    return res.status(400).json({ success: false, error: 'name, metric, operator, threshold required' });
  }
  const rule = AlertRuleRepo.create({ name, description, metric, operator, threshold, windowSeconds, severity, enabled, actions, cooldownSeconds });
  return res.status(201).json({ success: true, data: rule });
});

alertRuleRouter.put('/:id', (req, res) => {
  const rule = AlertRuleRepo.update(req.params.id, req.body);
  if (!rule) return res.status(404).json({ success: false, error: 'Rule not found' });
  return res.json({ success: true, data: rule });
});

alertRuleRouter.delete('/:id', (req, res) => {
  const deleted = AlertRuleRepo.delete(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: 'Rule not found' });
  return res.json({ success: true });
});

// ============================================================
// ALERTS
// ============================================================
export const alertRouter = Router();

alertRouter.get('/', (req, res) => {
  const page = parseInt(req.query.page as string) || 1;
  const pageSize = parseInt(req.query.pageSize as string) || 50;
  const onlyActive = req.query.active === 'true';
  const result = AlertRepo.list(page, pageSize, onlyActive);
  res.json({ success: true, ...result });
});

alertRouter.post('/:id/acknowledge', (req, res) => {
  const ok = AlertRepo.acknowledge(req.params.id);
  res.json({ success: ok });
});

alertRouter.post('/:id/resolve', (req, res) => {
  const ok = AlertRepo.resolve(req.params.id);
  res.json({ success: ok });
});

// ============================================================
// WORDLISTS
// ============================================================
export const wordlistRouter = Router();

wordlistRouter.get('/', (req, res) => {
  res.json({ success: true, data: WordlistRepo.list() });
});

wordlistRouter.get('/:id', (req, res) => {
  const wl = WordlistRepo.getById(req.params.id);
  if (!wl) return res.status(404).json({ success: false, error: 'Wordlist not found' });
  return res.json({ success: true, data: wl });
});

wordlistRouter.post('/', (req, res) => {
  const { name, description = '', category = 'custom', items = [] } = req.body;
  if (!name) return res.status(400).json({ success: false, error: 'Name required' });
  const wl = WordlistRepo.create({
    name, description, category,
    itemCount: items.length,
    filePath: `custom:${name.toLowerCase().replace(/\s+/g, '-')}`,
  });
  return res.status(201).json({ success: true, data: wl });
});

// ============================================================
// PAYLOAD TEMPLATES
// ============================================================
export const payloadTemplateRouter = Router();

payloadTemplateRouter.get('/', (req, res) => {
  const attackType = req.query.attackType as string | undefined;
  res.json({ success: true, data: PayloadTemplateRepo.list(attackType) });
});

payloadTemplateRouter.post('/', (req, res) => {
  const { name, type = 'body', template, variables = {} } = req.body;
  if (!name || !template) return res.status(400).json({ success: false, error: 'name, template required' });
  const tpl = PayloadTemplateRepo.create({ name, type, template, variables });
  return res.status(201).json({ success: true, data: tpl });
});

payloadTemplateRouter.delete('/:id', (req, res) => {
  const deleted = PayloadTemplateRepo.delete(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: 'Template not found' });
  return res.json({ success: true });
});

// ============================================================
// DASHBOARD & GLOBAL STATS
// ============================================================
export const dashboardRouter = Router();

dashboardRouter.get('/stats', (req, res) => {
  const activeScenarioIds = scenarioRunner.getActiveScenarioIds();
  const allStates = scenarioRunner.getAllStates();
  const activeStates = allStates.filter((s) => s.status === 'running' || s.status === 'paused');

  // Aggregate live metrics
  let totalRps = 0;
  let avgResponseTime = 0;
  let successRateSum = 0;
  let blockedRateSum = 0;
  let totalRequestsNow = 0;

  for (const state of activeStates) {
    totalRps += state.metrics.requestsPerSecond;
    avgResponseTime += state.metrics.avgResponseTimeMs;
    successRateSum += state.metrics.successRate;
    blockedRateSum += state.metrics.blockedRate;
    totalRequestsNow += state.metrics.totalRequests;
  }

  const count = activeStates.length || 1;

  res.json({
    success: true,
    data: {
      activeCampaigns: campaignRunner.getActiveCampaigns().length,
      activeScenarios: activeScenarioIds.length,
      totalRequestsToday: totalRequestsNow,
      requestsPerSecond: totalRps,
      avgResponseTime: avgResponseTime / count,
      successRate: successRateSum / count,
      activeAlerts: AlertRepo.getActiveCount(),
      blockedRate: blockedRateSum / count,
    },
  });
});

dashboardRouter.get('/live', (req, res) => {
  const states = scenarioRunner.getAllStates();
  res.json({ success: true, data: states });
});

dashboardRouter.get('/recent-alerts', (req, res) => {
  const { data } = AlertRepo.list(1, 10, false);
  res.json({ success: true, data });
});

// ============================================================
// SERVER-SENT EVENTS
// ============================================================
export const sseRouter = Router();

sseRouter.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();

  const clientId = uuidv4();
  const scenarioId = req.query.scenarioId as string | undefined;
  const campaignId = req.query.campaignId as string | undefined;

  eventBus.addSSEClient(clientId, res, { scenarioId, campaignId });

  // Send initial connected event
  res.write(`data: ${JSON.stringify({ type: 'connected', id: clientId, timestamp: new Date().toISOString() })}\n\n`);

  // Heartbeat every 30s
  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 30000);

  req.on('close', () => {
    clearInterval(heartbeat);
    eventBus.removeSSEClient(clientId);
  });
});

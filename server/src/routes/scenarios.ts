import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { ScenarioRepo, RequestRepo, MetricsRepo } from '../db/repositories';
import { scenarioRunner } from '../services/engine';
import { scheduleScenario, unscheduleScenario } from '../jobs/scheduler';
import type { ApiResponse } from '@api-abuse/shared';

const router = Router();

// ── List scenarios ──────────────────────────────────────────
router.get('/', (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const pageSize = parseInt(req.query.pageSize as string) || 20;
  const search = req.query.search as string | undefined;
  const result = ScenarioRepo.list(page, pageSize, search);
  res.json({ success: true, ...result });
});

// ── Get scenario ────────────────────────────────────────────
router.get('/:id', (req: Request, res: Response) => {
  const scenario = ScenarioRepo.getById(req.params.id);
  if (!scenario) return res.status(404).json({ success: false, error: 'Scenario not found' });
  return res.json({ success: true, data: scenario });
});

// ── Create scenario ─────────────────────────────────────────
const CreateScenarioSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().default(''),
  attackType: z.enum([
    'rate_limit_exhaustion', 'credential_stuffing', 'sql_injection',
    'path_traversal', 'header_injection', 'payload_fuzzing',
    'jwt_manipulation', 'xml_bomb', 'slowloris', 'distributed_flood',
    'replay_attack', 'parameter_pollution', 'business_logic_abuse',
    'scraping', 'bot_simulation',
  ]),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  targetConfig: z.object({
    baseUrl: z.string().url(),
    path: z.string().default('/'),
    method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']).default('GET'),
    headers: z.record(z.string()).default({}),
    auth: z.object({
      type: z.enum(['none', 'bearer', 'basic', 'apikey', 'oauth2', 'custom']).default('none'),
      token: z.string().optional(),
      username: z.string().optional(),
      password: z.string().optional(),
      apiKeyHeader: z.string().optional(),
      apiKeyValue: z.string().optional(),
    }).default({ type: 'none' }),
    timeout: z.number().default(10000),
    followRedirects: z.boolean().default(true),
    verifySsl: z.boolean().default(true),
  }),
  attackConfig: z.object({
    requestsPerSecond: z.number().positive().optional(),
    burstSize: z.number().positive().optional(),
    rampUpSeconds: z.number().min(0).optional(),
    duration: z.number().min(0).optional(),
    maxRequests: z.number().positive().optional(),
    concurrentWorkers: z.number().min(1).max(100).default(5),
    workerDelayMs: z.number().min(0).optional(),
    payloadStrategy: z.enum(['static', 'sequential', 'random', 'mutation', 'dictionary', 'generative']).default('random'),
    payloadTemplates: z.array(z.any()).optional(),
    wordlistId: z.string().optional(),
    jitter: z.number().min(0).max(1).optional(),
    retryOnFailure: z.boolean().optional(),
    retryCount: z.number().optional(),
    attackSpecific: z.record(z.unknown()).optional(),
  }),
  schedule: z.object({
    enabled: z.boolean().default(false),
    cronExpression: z.string().optional(),
    timezone: z.string().optional(),
    maxRuns: z.number().optional(),
  }).optional(),
  tags: z.array(z.string()).default([]),
});

router.post('/', (req: Request, res: Response) => {
  const parsed = CreateScenarioSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, error: parsed.error.message });
  }
  const scenario = ScenarioRepo.create(parsed.data as any);

  // Register schedule if enabled
  if (scenario.schedule?.enabled && scenario.schedule.cronExpression) {
    scheduleScenario(scenario.id, scenario.schedule.cronExpression);
  }

  return res.status(201).json({ success: true, data: scenario });
});

// ── Update scenario ─────────────────────────────────────────
router.put('/:id', (req: Request, res: Response) => {
  const existing = ScenarioRepo.getById(req.params.id);
  if (!existing) return res.status(404).json({ success: false, error: 'Scenario not found' });

  const scenario = ScenarioRepo.update(req.params.id, req.body);
  if (!scenario) return res.status(500).json({ success: false, error: 'Update failed' });

  // Refresh schedule
  unscheduleScenario(scenario.id);
  if (scenario.schedule?.enabled && scenario.schedule.cronExpression) {
    scheduleScenario(scenario.id, scenario.schedule.cronExpression);
  }

  return res.json({ success: true, data: scenario });
});

// ── Delete scenario ─────────────────────────────────────────
router.delete('/:id', (req: Request, res: Response) => {
  // Stop if running, then wipe in-memory state so /dashboard/live won't return stale data
  scenarioRunner.stop(req.params.id);
  scenarioRunner.clearState(req.params.id);
  unscheduleScenario(req.params.id);

  const deleted = ScenarioRepo.delete(req.params.id);
  if (!deleted) return res.status(404).json({ success: false, error: 'Scenario not found' });

  return res.json({ success: true, message: 'Scenario deleted' });
});

// ── Start scenario ──────────────────────────────────────────
router.post('/:id/start', async (req: Request, res: Response) => {
  const scenario = ScenarioRepo.getById(req.params.id);
  if (!scenario) return res.status(404).json({ success: false, error: 'Scenario not found' });

  const state = scenarioRunner.getState(req.params.id);
  if (state && state.status === 'running') {
    return res.status(409).json({ success: false, error: 'Scenario already running' });
  }

  // Start async - don't await
  scenarioRunner.start(scenario).catch(console.error);

  return res.json({ success: true, message: 'Scenario started', data: { scenarioId: scenario.id } });
});

// ── Pause scenario ──────────────────────────────────────────
router.post('/:id/pause', (req: Request, res: Response) => {
  scenarioRunner.pause(req.params.id);
  return res.json({ success: true, message: 'Scenario paused' });
});

// ── Resume scenario ─────────────────────────────────────────
router.post('/:id/resume', (req: Request, res: Response) => {
  scenarioRunner.resume(req.params.id);
  return res.json({ success: true, message: 'Scenario resumed' });
});

// ── Stop scenario ───────────────────────────────────────────
router.post('/:id/stop', (req: Request, res: Response) => {
  scenarioRunner.stop(req.params.id);
  return res.json({ success: true, message: 'Scenario stopped' });
});

// ── Get run state ───────────────────────────────────────────
router.get('/:id/state', (req: Request, res: Response) => {
  const state = scenarioRunner.getState(req.params.id);
  return res.json({ success: true, data: state });
});

// ── Get request logs ────────────────────────────────────────
router.get('/:id/requests', (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const pageSize = parseInt(req.query.pageSize as string) || 50;
  const result = RequestRepo.listByScenario(req.params.id, page, pageSize);
  return res.json({ success: true, ...result });
});

// ── Get metrics time series ─────────────────────────────────
router.get('/:id/metrics', (req: Request, res: Response) => {
  const from = req.query.from as string || new Date(Date.now() - 3600000).toISOString();
  const to = req.query.to as string || new Date().toISOString();
  const limit = parseInt(req.query.limit as string) || 60;

  const metrics = req.query.from
    ? MetricsRepo.getTimeSeries(req.params.id, from, to)
    : MetricsRepo.getLatest(req.params.id, limit);

  return res.json({ success: true, data: metrics });
});

// ── Purge request logs ──────────────────────────────────────
router.delete('/:id/requests', (req: Request, res: Response) => {
  const count = RequestRepo.purgeByScenario(req.params.id);
  return res.json({ success: true, message: `Purged ${count} records` });
});

// ── Status distribution ─────────────────────────────────────
router.get('/:id/status-distribution', (req: Request, res: Response) => {
  const dist = RequestRepo.getStatusDistribution(req.params.id);
  return res.json({ success: true, data: dist });
});

// ── Duplicate scenario ──────────────────────────────────────
router.post('/:id/duplicate', (req: Request, res: Response) => {
  const existing = ScenarioRepo.getById(req.params.id);
  if (!existing) return res.status(404).json({ success: false, error: 'Scenario not found' });

  const { id, createdAt, updatedAt, ...rest } = existing;
  const copy = ScenarioRepo.create({
    ...rest,
    name: `${rest.name} (copy)`,
    schedule: rest.schedule ? { ...rest.schedule, enabled: false } : undefined,
  });

  return res.status(201).json({ success: true, data: copy });
});

export default router;

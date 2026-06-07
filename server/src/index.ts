import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { requestLogger, errorHandler, logger } from './middleware/logging';
import scenarioRouter from './routes/scenarios';
import {
  campaignRouter,
  alertRuleRouter,
  alertRouter,
  wordlistRouter,
  payloadTemplateRouter,
  dashboardRouter,
  sseRouter,
} from './routes/index';
import { initScheduler } from './jobs/scheduler';
import { initCleanup } from './jobs/cleanup';
import { initDb, getDb } from './db/database';
import { scenarioRunner } from './services/engine';

const PORT = parseInt(process.env.PORT ?? '3001', 10);
const app = express();

// ── Middleware ───────────────────────────────────────────────
app.use(cors({ origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'] }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

// ── Routes ───────────────────────────────────────────────────
app.use('/api/scenarios', scenarioRouter);
app.use('/api/campaigns', campaignRouter);
app.use('/api/alert-rules', alertRuleRouter);
app.use('/api/alerts', alertRouter);
app.use('/api/wordlists', wordlistRouter);
app.use('/api/payload-templates', payloadTemplateRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/sse', sseRouter);

// ── Health ───────────────────────────────────────────────────
app.get('/health', (req, res) => {
  const db = getDb();
  const dbOk = db.prepare('SELECT 1').get();
  res.json({
    status: 'ok',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    db: dbOk ? 'connected' : 'error',
    uptime: process.uptime(),
  });
});

app.use(errorHandler);

// ── Serve built React app (production) ────────────────────────
const CLIENT_DIST = path.resolve(process.cwd(), '../client/dist');
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api/')) {
      res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    }
  });
  logger.info({ clientDist: CLIENT_DIST }, 'Serving React app');
}

// ── Bootstrap ─────────────────────────────────────────────────
async function bootstrap(): Promise<void> {
  // Init DB (runs migrations)
  await initDb();
  logger.info('Database initialized');

  // ── Critical #1: Startup reconciliation ──────────────────
  // Reset any campaigns that were left in running/paused state from a previous
  // server instance (crash or unclean shutdown). Without this they'd appear
  // active in the UI forever while no workers are actually running.
  const db = getDb();
  const staleCampaigns = db
    .prepare("UPDATE campaigns SET status = 'idle' WHERE status IN ('running', 'paused')")
    .run();
  if (staleCampaigns.changes > 0) {
    logger.warn({ count: staleCampaigns.changes }, 'Reset stale campaign statuses on startup');
  }

  // Auto-resolve alerts that are still open from a previous session.
  // Since all workers stopped on restart, these conditions are no longer active.
  const staleAlerts = db
    .prepare("UPDATE alerts SET resolved_at = datetime('now') WHERE resolved_at IS NULL AND triggered_at < datetime('now', '-1 hour')")
    .run();
  if (staleAlerts.changes > 0) {
    logger.info({ count: staleAlerts.changes }, 'Auto-resolved stale alerts on startup');
  }

  // Start scheduler
  initScheduler();
  logger.info('Scheduler started');

  // ── Critical #2: Start request log cleanup job ────────────
  initCleanup();

  // ── Critical #3: Graceful shutdown handlers ───────────────
  // Flush all pending request buffers to DB before the process exits,
  // preventing data loss when the server is stopped cleanly (SIGTERM from
  // Docker/PM2/Ctrl-C) or restarted by tsx watch.
  let shuttingDown = false;
  const gracefulShutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Received shutdown signal');
    await scenarioRunner.shutdown();
    process.exit(0);
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT',  () => gracefulShutdown('SIGINT'));

  app.listen(PORT, () => {
    logger.info({ port: PORT }, `API Abuse Simulator server running on http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  logger.error({ err }, 'Failed to start server');
  process.exit(1);
});

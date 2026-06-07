import cron from 'node-cron';
import pino from 'pino';
import { ScenarioRepo, AlertRepo } from '../db/repositories';
import { scenarioRunner } from '../services/engine';
import { getDb } from '../db/database';

const logger = pino({ name: 'scheduler' });

// Registry of active cron jobs
const activeJobs = new Map<string, cron.ScheduledTask>();

export function initScheduler(): void {
  logger.info('Scheduler initialized');

  // Heartbeat metrics broadcast - every 2 seconds
  cron.schedule('*/2 * * * * *', broadcastHeartbeat);

  // Cleanup old request records - every hour (keep 24h of data)
  cron.schedule('0 * * * *', cleanupOldData);

  // Resolve stale alerts - every 5 minutes
  cron.schedule('*/5 * * * *', resolveStaleAlerts);

  // Reload scenario schedules - every minute
  cron.schedule('* * * * *', reloadScenarioSchedules);

  // Load all existing scenario schedules on startup
  loadScenarioSchedules();
}

function broadcastHeartbeat(): void {
  // This is handled by engine's metrics update
}

async function cleanupOldData(): Promise<void> {
  try {
    const db = getDb();
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const deleted = db.prepare("DELETE FROM request_records WHERE timestamp < ?").run(cutoff);
    const deletedMetrics = db.prepare("DELETE FROM aggregated_metrics WHERE window_start < ?").run(cutoff);

    if (deleted.changes > 0 || deletedMetrics.changes > 0) {
      logger.info({ deletedRequests: deleted.changes, deletedMetrics: deletedMetrics.changes }, 'Cleaned up old data');
    }
  } catch (err) {
    logger.error({ err }, 'Failed to clean up old data');
  }
}

async function resolveStaleAlerts(): Promise<void> {
  try {
    const db = getDb();
    // Auto-resolve alerts older than 1 hour that are still unresolved
    const stale = db.prepare(`
      UPDATE alerts
      SET resolved_at = datetime('now')
      WHERE resolved_at IS NULL
      AND datetime(triggered_at) < datetime('now', '-1 hour')
    `).run();

    if (stale.changes > 0) {
      logger.info({ count: stale.changes }, 'Auto-resolved stale alerts');
    }
  } catch (err) {
    logger.error({ err }, 'Failed to resolve stale alerts');
  }
}

function loadScenarioSchedules(): void {
  const { data: scenarios } = ScenarioRepo.list(1, 1000);
  for (const scenario of scenarios) {
    if (scenario.schedule?.enabled && scenario.schedule.cronExpression) {
      scheduleScenario(scenario.id, scenario.schedule.cronExpression);
    }
  }
  logger.info({ count: activeJobs.size }, 'Loaded scenario schedules');
}

function reloadScenarioSchedules(): void {
  const { data: scenarios } = ScenarioRepo.list(1, 1000);

  // Remove jobs for deleted scenarios
  for (const [id] of activeJobs) {
    if (!scenarios.find((s) => s.id === id)) {
      unscheduleScenario(id);
    }
  }

  // Add/update schedules
  for (const scenario of scenarios) {
    if (scenario.schedule?.enabled && scenario.schedule.cronExpression) {
      if (!activeJobs.has(scenario.id)) {
        scheduleScenario(scenario.id, scenario.schedule.cronExpression);
      }
    } else {
      unscheduleScenario(scenario.id);
    }
  }
}

export function scheduleScenario(scenarioId: string, cronExpression: string): void {
  // Validate cron expression
  if (!cron.validate(cronExpression)) {
    logger.warn({ scenarioId, cronExpression }, 'Invalid cron expression');
    return;
  }

  // Remove existing job if any
  unscheduleScenario(scenarioId);

  // Read timezone upfront
  const scenarioForTz = ScenarioRepo.getById(scenarioId);
  const timezone = scenarioForTz?.schedule?.timezone;

  const task = cron.schedule(cronExpression, async () => {
    const scenario = ScenarioRepo.getById(scenarioId);
    if (!scenario || !scenario.schedule?.enabled) {
      unscheduleScenario(scenarioId);
      return;
    }

    // Check max runs
    const runCount = scenario.schedule.runCount ?? 0;
    if (scenario.schedule.maxRuns && runCount >= scenario.schedule.maxRuns) {
      logger.info({ scenarioId }, 'Scenario reached max runs, unscheduling');
      unscheduleScenario(scenarioId);
      ScenarioRepo.update(scenarioId, {
        schedule: { ...scenario.schedule, enabled: false },
      });
      return;
    }

    // Don't start if already running
    const state = scenarioRunner.getState(scenarioId);
    if (state && state.status === 'running') {
      logger.info({ scenarioId }, 'Scheduled run skipped - already running');
      return;
    }

    logger.info({ scenarioId }, 'Starting scheduled scenario run');

    // Update run count and last run
    ScenarioRepo.update(scenarioId, {
      schedule: {
        ...scenario.schedule,
        lastRun: new Date().toISOString(),
        runCount: runCount + 1,
      },
    });

    scenarioRunner.start(scenario).catch((err) => {
      logger.error({ err, scenarioId }, 'Scheduled scenario run failed');
    });
  }, { timezone });

  activeJobs.set(scenarioId, task);
  logger.info({ scenarioId, cronExpression }, 'Scenario scheduled');
}

export function unscheduleScenario(scenarioId: string): void {
  const job = activeJobs.get(scenarioId);
  if (job) {
    job.stop();
    activeJobs.delete(scenarioId);
    logger.info({ scenarioId }, 'Scenario unscheduled');
  }
}

export function getScheduledScenarios(): string[] {
  return Array.from(activeJobs.keys());
}

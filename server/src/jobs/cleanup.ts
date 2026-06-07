import cron from 'node-cron';
import { RequestRepo, MetricsRepo } from '../db/repositories';
import { logger } from '../middleware/logging';

// Keep request records for 7 days
const REQUEST_TTL_DAYS = 7;

// Keep aggregated metrics for 30 days
const METRICS_TTL_DAYS = 30;

// Hard cap: if total request_records > 500k, delete oldest 50k
const MAX_TOTAL_REQUESTS = 500_000;
const OVERFLOW_DELETE_CHUNK = 50_000;

export function runCleanup(): void {
  try {
    // 1. Prune old request records
    const requestsDeleted = RequestRepo.pruneOlderThan(REQUEST_TTL_DAYS);
    if (requestsDeleted > 0) {
      logger.info({ requestsDeleted, ttlDays: REQUEST_TTL_DAYS }, 'Pruned old request records');
    }

    // 2. Overflow protection — hard cap regardless of age
    const overflowDeleted = RequestRepo.pruneGlobalOverflow(MAX_TOTAL_REQUESTS, OVERFLOW_DELETE_CHUNK);
    if (overflowDeleted > 0) {
      logger.warn({ overflowDeleted, maxTotal: MAX_TOTAL_REQUESTS }, 'Request log overflow — pruned oldest records');
    }

    // 3. Prune old aggregated metrics
    const metricsDeleted = MetricsRepo.pruneOlderThan(METRICS_TTL_DAYS);
    if (metricsDeleted > 0) {
      logger.info({ metricsDeleted, ttlDays: METRICS_TTL_DAYS }, 'Pruned old aggregated metrics');
    }

    const remaining = RequestRepo.countAll();
    logger.info({ remaining }, 'Cleanup complete');
  } catch (err) {
    logger.error({ err }, 'Cleanup job failed');
  }
}

export function initCleanup(): void {
  // Run immediately on startup to catch any backlog
  runCleanup();

  // Then run every hour
  cron.schedule('0 * * * *', () => {
    logger.info('Running scheduled cleanup');
    runCleanup();
  });

  logger.info('Cleanup job initialized (runs hourly)');
}

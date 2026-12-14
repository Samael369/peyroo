import { createApp } from './app.js';
import { env } from './config/env.js';
import { pool } from './infrastructure/db/pool.js';
import { redis } from './infrastructure/redis/client.js';
import { settleCompletedSessions } from './modules/booking/booking.service.js';
import { expirePastUnbookedSlots, purgeOldCancelledSlots } from './modules/slot/slot.repository.js';
import { logError, logInfo } from './shared/logger.js';
import { reconcileExpiredHolds } from './shared/reconcileHolds.js';

const RETENTION_DAYS = 30;
const MAINTENANCE_INTERVAL_MS = 5 * 60 * 1000;
const RETENTION_INTERVAL_MS = 24 * 60 * 60 * 1000;

const app = createApp();

async function runFrequentMaintenance() {
  try {
    await reconcileExpiredHolds();
    const expired = await expirePastUnbookedSlots();
    if (expired > 0) {
      logInfo('maintenance.slots_archived', { count: expired });
    }
    const settled = await settleCompletedSessions();
    if (settled > 0) {
      logInfo('maintenance.sessions_settled', { count: settled });
    }
  } catch (err) {
    logError('maintenance.frequent_failed', err);
  }
}

async function runSlotRetentionCleanup() {
  try {
    const purged = await purgeOldCancelledSlots(RETENTION_DAYS);
    if (purged > 0) {
      logInfo('maintenance.slots_purged', { count: purged, retentionDays: RETENTION_DAYS });
    }
  } catch (err) {
    logError('maintenance.retention_failed', err);
  }
}

async function start() {
  await pool.query('SELECT 1');
  await redis.ping();
  await runFrequentMaintenance();
  await runSlotRetentionCleanup();

  const maintenanceTimer = setInterval(() => {
    void runFrequentMaintenance();
  }, MAINTENANCE_INTERVAL_MS);
  maintenanceTimer.unref();

  const cleanupTimer = setInterval(() => {
    void runSlotRetentionCleanup();
  }, RETENTION_INTERVAL_MS);
  cleanupTimer.unref();

  const server = app.listen(env.PORT, () => {
    logInfo('server.started', { port: env.PORT, env: env.NODE_ENV });
  });

  const shutdown = async () => {
    clearInterval(maintenanceTimer);
    clearInterval(cleanupTimer);
    server.close();
    await pool.end();
    await redis.quit();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

start().catch((err) => {
  logError('server.startup_failed', err);
  process.exit(1);
});

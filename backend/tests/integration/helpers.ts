import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';

// Configure isolated test schema & Redis prefix BEFORE importing app/pool/env
process.env.NODE_ENV = 'test';
process.env.PG_SCHEMA = 'peyroo_test';
process.env.REDIS_URL = '';
process.env.REDIS_KEY_PREFIX = 'test:';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-peyroo-jwt-secret-key-12345';
process.env.WEBHOOK_SIGNING_SECRET =
  process.env.WEBHOOK_SIGNING_SECRET || 'test-peyroo-webhook-secret-12345';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  process.env.DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5432/peyroo';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, '../../src/infrastructure/db/migrations');

export const CSRF_HEADER = { 'X-Requested-With': 'PeyrooApp' };

let initialized = false;

export async function getTestApp() {
  const { createApp } = await import('../../src/app.js');
  return createApp();
}

export async function setupTestSchema() {
  const { pool } = await import('../../src/infrastructure/db/pool.js');
  if (!initialized) {
    const files = (await fs.readdir(migrationsDir))
      .filter((f) => f.endsWith('.sql'))
      .sort();
    await pool.query('CREATE SCHEMA IF NOT EXISTS peyroo_test');
    const client = await pool.connect();
    try {
      await client.query('SET search_path TO peyroo_test, public');
      for (const file of files) {
        const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
        await client.query(sql);
      }
    } finally {
      client.release();
    }
    initialized = true;
  }
}

export async function resetTestData() {
  const { pool } = await import('../../src/infrastructure/db/pool.js');
  const { redis } = await import('../../src/infrastructure/redis/client.js');

  await pool.query(`
    TRUNCATE TABLE
      peyroo_test.audit_logs,
      peyroo_test.withdrawal_requests,
      peyroo_test.wallet_transactions,
      peyroo_test.notifications,
      peyroo_test.reviews,
      peyroo_test.payment_transactions,
      peyroo_test.session_agendas,
      peyroo_test.bookings,
      peyroo_test.availability_slots,
      peyroo_test.mentor_profiles,
      peyroo_test.mentor_applications,
      peyroo_test.user_accounts
    RESTART IDENTITY CASCADE
  `);
  await redis.flushall();
}

export async function closeTestInfra() {
  const { pool } = await import('../../src/infrastructure/db/pool.js');
  const { redis } = await import('../../src/infrastructure/redis/client.js');
  await pool.end();
  await redis.quit();
}

export async function registerAndLogin(
  app: ReturnType<typeof import('../../src/app.js').createApp>,
  user: { email: string; password?: string; fullName: string },
) {
  const password = user.password ?? 'Password123!';
  const agent = request.agent(app);

  const regRes = await agent
    .post('/api/auth/register')
    .set(CSRF_HEADER)
    .send({ email: user.email, password, fullName: user.fullName });

  if (regRes.status !== 201) {
    throw new Error(`Register failed (${regRes.status}): ${JSON.stringify(regRes.body)}`);
  }

  const loginRes = await agent
    .post('/api/auth/login')
    .set(CSRF_HEADER)
    .send({ email: user.email, password });

  if (loginRes.status !== 200) {
    throw new Error(`Login failed (${loginRes.status}): ${JSON.stringify(loginRes.body)}`);
  }

  return {
    agent,
    user: loginRes.body.data.user as { id: string; email: string; fullName: string },
    cookies: loginRes.headers['set-cookie'],
  };
}

export async function activateMentorForTest(
  userId: string,
  input: {
    headline: string;
    biography: string;
    expertiseTags: string[];
    baseSessionRate: number;
    currency: string;
    defaultMeetingUrl: string;
  },
) {
  const { activateMentorProfile } = await import('../../src/modules/mentor/mentor.service.js');
  return activateMentorProfile(userId, input);
}

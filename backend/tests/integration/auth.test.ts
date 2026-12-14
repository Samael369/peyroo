import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  closeTestInfra,
  CSRF_HEADER,
  getTestApp,
  registerAndLogin,
  resetTestData,
  setupTestSchema,
} from './helpers.js';

describe('Integration — Auth, Cookies, CSRF, Redis Logout Revocation & Suspension', () => {
  let app: Awaited<ReturnType<typeof getTestApp>>;

  beforeAll(async () => {
    await setupTestSchema();
    app = await getTestApp();
  });

  beforeEach(async () => {
    await resetTestData();
  });

  afterAll(async () => {
    await closeTestInfra();
  });

  it('registers, prevents duplicate email (409), logs in with HttpOnly cookie, and revokes JWT on logout', async () => {
    const { agent, cookies } = await registerAndLogin(app, {
      email: 'amir@example.com',
      fullName: 'Amir Hosseini',
    });

    // Duplicate email rejected with 409
    const dupRes = await request(app)
      .post('/api/auth/register')
      .set(CSRF_HEADER)
      .send({ email: 'amir@example.com', password: 'Password123!', fullName: 'Amir 2' });
    expect(dupRes.status).toBe(409);

    // Cookie attributes check
    const sessionCookie = Array.isArray(cookies)
      ? cookies.find((c: string) => c.startsWith('peyroo_session='))
      : undefined;
    expect(sessionCookie).toBeDefined();
    expect(sessionCookie).toContain('HttpOnly');
    expect(sessionCookie).toContain('SameSite=Lax');
    expect(sessionCookie).not.toContain('Max-Age');

    // Authenticated profile check works
    const meRes = await agent.get('/api/users/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe('amir@example.com');
    expect(meRes.body.data.activeMode).toBe('MENTEE');

    // Logout revokes token in Redis
    const logoutRes = await agent.post('/api/auth/logout').set(CSRF_HEADER);
    expect(logoutRes.status).toBe(200);

    // Replaying the old cookie after logout fails with 401 TOKEN_REVOKED
    const replayRes = await request(app)
      .get('/api/users/me')
      .set('Cookie', sessionCookie!);
    expect(replayRes.status).toBe(401);
    expect(replayRes.body.error.code).toBe('TOKEN_REVOKED');
  });

  it('rejects mutating requests missing CSRF header (403) and blocks suspended accounts immediately', async () => {
    const noCsrfRes = await request(app)
      .post('/api/auth/register')
      .send({ email: 'nocsrf@example.com', password: 'Password123!', fullName: 'No CSRF' });
    expect(noCsrfRes.status).toBe(403);
    expect(noCsrfRes.body.error.code).toBe('CSRF_HEADER_MISSING');

    const { agent, user } = await registerAndLogin(app, {
      email: 'suspended@example.com',
      fullName: 'Suspended User',
    });

    const { pool } = await import('../../src/infrastructure/db/pool.js');
    await pool.query(`UPDATE peyroo_test.user_accounts SET status = 'SUSPENDED' WHERE id = $1`, [
      user.id,
    ]);

    const meRes = await agent.get('/api/users/me');
    expect(meRes.status).toBe(403);
    expect(meRes.body.error.code).toBe('ACCOUNT_SUSPENDED');
  });

  it('forbids switching to MENTOR mode if mentor capability is not activated', async () => {
    const { agent } = await registerAndLogin(app, {
      email: 'menteeonly@example.com',
      fullName: 'Mentee Only',
    });

    const res = await agent
      .patch('/api/users/me/active-mode')
      .set(CSRF_HEADER)
      .send({ activeMode: 'MENTOR' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('MENTOR_CAPABILITY_REQUIRED');
  });

  it('persists wallet deposits and rejects deposits below 50,000 IRR (422)', async () => {
    const { agent } = await registerAndLogin(app, {
      email: 'wallet-user@example.com',
      fullName: 'Wallet User',
    });

    const badDeposit = await agent
      .post('/api/users/me/wallet/deposit')
      .set(CSRF_HEADER)
      .send({ amount: 10000 });
    expect(badDeposit.status).toBe(422);

    const deposit1 = await agent
      .post('/api/users/me/wallet/deposit')
      .set(CSRF_HEADER)
      .send({ amount: 250000 });
    expect(deposit1.status).toBe(200);
    expect(deposit1.body.data.walletBalance).toBe(250000);

    const meRes = await agent.get('/api/users/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.walletBalance).toBe(250000);
  });
});

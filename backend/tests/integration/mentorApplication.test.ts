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

const VALID_APPLICATION = {
  fullName: 'رضا محمدی',
  email: 'reza.applicant@example.com',
  phone: '09121112233',
  province: 'تهران',
  city: 'تهران (مرکز استان)',
  motivations: ['giveback'],
  headline: 'Senior Distributed Systems Engineer',
  experienceYears: '8+',
  companySelect: 'bazaar',
  companyDetail: 'Core Infrastructure',
  linkedinUrl: 'https://linkedin.com/in/reza',
  githubUrl: 'https://github.com/reza',
  blogUrl: '',
  biography: 'بیش از ۹ سال سابقه طراحی معماری سیستم‌های توزیع‌شده و پایگاه‌داده‌های پرتراکنش.',
  expertiseTags: ['PostgreSQL', 'Golang', 'Kafka'],
  customTopic: 'طراحی سیستم‌های تحمل‌پذیر خطا',
  defaultDurationMinutes: 45,
  baseSessionRate: 450000,
  currency: 'IRR',
  defaultMeetingUrl: 'https://meet.google.com/reza-mentor-room',
  weeklySessions: 4,
  offerSprint: true,
};

describe('Integration — Mentor Application Submission & Admin Vetting Approval Workflow', () => {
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

  it('requires admin approval before applicant becomes an active mentor', async () => {
    const { pool } = await import('../../src/infrastructure/db/pool.js');

    const applicant = await registerAndLogin(app, {
      email: 'reza.applicant@example.com',
      fullName: 'رضا محمدی',
    });

    const admin = await registerAndLogin(app, {
      email: 'admin@peyroo.ir',
      fullName: 'مدیر پلتفرم پیرو',
    });

    // Promote seeded admin flag in test DB
    await pool.query(`UPDATE peyroo_test.user_accounts SET is_admin = TRUE WHERE email = $1`, [
      'admin@peyroo.ir',
    ]);

    // 1. Applicant submits mentor application -> PENDING, not mentor yet
    const submitRes = await applicant.agent
      .post('/api/mentor-applications')
      .set(CSRF_HEADER)
      .send(VALID_APPLICATION);
    expect(submitRes.status).toBe(201);
    const appId = submitRes.body.data.application.id as string;
    expect(submitRes.body.data.application.status).toBe('PENDING');
    expect(submitRes.body.data.application.trackingCode).toMatch(/^PEY-MTR-/);

    const meBefore = await applicant.agent.get('/api/users/me');
    expect(meBefore.status).toBe(200);
    expect(meBefore.body.data.user.isMentorEnabled).toBe(false);
    expect(meBefore.body.data.mentorApplication.status).toBe('PENDING');

    // Cannot publish slots while PENDING
    const futureStart = new Date(Date.now() + 48 * 60 * 60 * 1000);
    futureStart.setMinutes(0, 0, 0);
    const slotAttempt = await applicant.agent
      .post('/api/slots')
      .set(CSRF_HEADER)
      .send({ startTime: futureStart.toISOString(), durationMinutes: 45 });
    expect(slotAttempt.status).toBe(403);

    // Not in public catalog while PENDING
    const catalogBefore = await request(app).get('/api/mentors');
    expect(catalogBefore.status).toBe(200);
    expect(catalogBefore.body.data.mentors).toHaveLength(0);

    // 2. Non-admin cannot view or approve admin applications (403 ADMIN_REQUIRED)
    const nonAdminList = await applicant.agent.get('/api/admin/mentor-applications');
    expect(nonAdminList.status).toBe(403);
    expect(nonAdminList.body.error.code).toBe('ADMIN_REQUIRED');

    // 3. Admin views list and rejects with contact note -> applicant resubmits
    const adminList = await admin.agent.get('/api/admin/mentor-applications?status=PENDING');
    expect(adminList.status).toBe(200);
    expect(adminList.body.data.applications).toHaveLength(1);
    expect(adminList.body.data.counts.pending).toBe(1);

    const rejectRes = await admin.agent
      .post(`/api/admin/mentor-applications/${appId}/reject`)
      .set(CSRF_HEADER)
      .send({ adminNotes: 'لطفاً لینک گیت‌هاب را به‌روزرسانی کنید.' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.application.status).toBe('REJECTED');
    expect(rejectRes.body.data.application.adminNotes).toContain('گیت‌هاب');

    // Resubmit moves back to PENDING
    const resubmitRes = await applicant.agent
      .post('/api/mentor-applications')
      .set(CSRF_HEADER)
      .send({ ...VALID_APPLICATION, githubUrl: 'https://github.com/reza-updated' });
    expect(resubmitRes.status).toBe(201);
    expect(resubmitRes.body.data.application.status).toBe('PENDING');
    expect(resubmitRes.body.data.application.adminNotes).toBeNull();

    // 4. Admin approves after verification call -> APPROVED & mentor enabled
    const approveRes = await admin.agent
      .post(`/api/admin/mentor-applications/${appId}/approve`)
      .set(CSRF_HEADER)
      .send({ adminNotes: 'تماس تلفنی انجام شد و سوابق تایید گردید.' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.application.status).toBe('APPROVED');

    const meAfter = await applicant.agent.get('/api/users/me');
    expect(meAfter.status).toBe(200);
    expect(meAfter.body.data.user.isMentorEnabled).toBe(true);
    expect(meAfter.body.data.mentorProfile.headline).toBe(VALID_APPLICATION.headline);

    const catalogAfter = await request(app).get('/api/mentors');
    expect(catalogAfter.status).toBe(200);
    expect(catalogAfter.body.data.mentors).toHaveLength(1);

    // Approved mentor can publish slots now
    const slotAfter = await applicant.agent
      .post('/api/slots')
      .set(CSRF_HEADER)
      .send({ startTime: futureStart.toISOString(), durationMinutes: 45 });
    expect(slotAfter.status).toBe(201);
  });

  it('allows an admin to grant and revoke admin privileges for other users while blocking self-demotion', async () => {
    const { pool } = await import('../../src/infrastructure/db/pool.js');

    const rootAdmin = await registerAndLogin(app, {
      email: 'root-admin@peyroo.ir',
      fullName: 'مدیر اصلی',
    });
    const staffUser = await registerAndLogin(app, {
      email: 'staff@peyroo.ir',
      fullName: 'کارشناس بررسی',
    });

    await pool.query(`UPDATE peyroo_test.user_accounts SET is_admin = TRUE WHERE email = $1`, [
      'root-admin@peyroo.ir',
    ]);

    // Non-admin cannot list users or change admin roles
    const nonAdminUsers = await staffUser.agent.get('/api/admin/users');
    expect(nonAdminUsers.status).toBe(403);
    expect(nonAdminUsers.body.error.code).toBe('ADMIN_REQUIRED');

    const nonAdminPromote = await staffUser.agent
      .patch(`/api/admin/users/${staffUser.user.id}/admin-role`)
      .set(CSRF_HEADER)
      .send({ isAdmin: true });
    expect(nonAdminPromote.status).toBe(403);

    // Admin lists users
    const listRes = await rootAdmin.agent.get('/api/admin/users');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.users).toHaveLength(2);

    // Admin promotes staffUser -> staffUser can now call /api/admin/users
    const grantRes = await rootAdmin.agent
      .patch(`/api/admin/users/${staffUser.user.id}/admin-role`)
      .set(CSRF_HEADER)
      .send({ isAdmin: true });
    expect(grantRes.status).toBe(200);
    expect(grantRes.body.data.user.isAdmin).toBe(true);

    const promotedAccess = await staffUser.agent.get('/api/admin/users');
    expect(promotedAccess.status).toBe(200);

    // Admin cannot revoke their own admin access
    const selfRevoke = await rootAdmin.agent
      .patch(`/api/admin/users/${rootAdmin.user.id}/admin-role`)
      .set(CSRF_HEADER)
      .send({ isAdmin: false });
    expect(selfRevoke.status).toBe(403);
    expect(selfRevoke.body.error.code).toBe('CANNOT_REVOKE_SELF_ADMIN');

    // Admin revokes staffUser -> staffUser loses access (403)
    const revokeRes = await rootAdmin.agent
      .patch(`/api/admin/users/${staffUser.user.id}/admin-role`)
      .set(CSRF_HEADER)
      .send({ isAdmin: false });
    expect(revokeRes.status).toBe(200);
    expect(revokeRes.body.data.user.isAdmin).toBe(false);

    const revokedAccess = await staffUser.agent.get('/api/admin/users');
    expect(revokedAccess.status).toBe(403);
  });
});

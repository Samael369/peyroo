import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  CSRF_HEADER,
  activateMentorForTest,
  closeTestInfra,
  getTestApp,
  registerAndLogin,
  resetTestData,
  setupTestSchema,
} from './helpers.js';

describe('Wallet Ledger, Withdrawals, Account Management, Admin Tools & Security', () => {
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

  async function createAdminAgent() {
    const admin = await registerAndLogin(app, {
      email: 'admin@peyroo.ir',
      fullName: 'مدیر کل پیرو',
    });
    const { pool } = await import('../../src/infrastructure/db/pool.js');
    await pool.query(`UPDATE peyroo_test.user_accounts SET is_admin = TRUE WHERE id = $1`, [
      admin.user.id,
    ]);
    return admin;
  }

  it('tracks wallet ledger across deposit, booking payment, payout, withdrawal reject refund, and approve', async () => {
    const admin = await createAdminAgent();
    const mentor = await registerAndLogin(app, {
      email: 'mentor-wallet@peyroo.ir',
      fullName: 'سارا منتور',
    });
    const mentee = await registerAndLogin(app, {
      email: 'mentee-wallet@peyroo.ir',
      fullName: 'رضا منتی',
    });

    await activateMentorForTest(mentor.user.id, {
      headline: 'معمار نرم‌افزار',
      biography: 'تجربه طراحی سیستم‌های توزیع‌شده و مقیاس‌پذیر در مقیاس بالا.',
      expertiseTags: ['Backend', 'PostgreSQL'],
      baseSessionRate: 400000,
      currency: 'IRR',
      defaultMeetingUrl: 'https://meet.jit.si/peyroo-wallet-test',
    });

    const startTime = new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString();
    const slotRes = await mentor.agent
      .post('/api/slots')
      .set(CSRF_HEADER)
      .send({ startTime, durationMinutes: 45, sessionRate: 400000 });
    expect(slotRes.status).toBe(201);
    const slotId = slotRes.body.data.slot.id;

    // 1. Mentee deposits 500,000
    const depRes = await mentee.agent
      .post('/api/users/me/wallet/deposit')
      .set(CSRF_HEADER)
      .send({ amount: 500000 });
    expect(depRes.status).toBe(200);
    expect(depRes.body.data.walletBalance).toBe(500000);

    // 2. Mentee books & pays with wallet
    const bookRes = await mentee.agent
      .post('/api/bookings')
      .set(CSRF_HEADER)
      .send({
        slotId,
        agenda: {
          topicObjective: 'بررسی معماری دیتابیس',
          specificQuestions: 'چطور ایندکس‌ها را بهینه کنیم؟',
        },
      });
    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.body.data.bookingId;

    const payRes = await mentee.agent
      .post('/api/payments/wallet')
      .set(CSRF_HEADER)
      .send({ bookingId });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.walletBalance).toBe(100000);

    // Check mentee ledger has SESSION_PAYMENT and DEPOSIT
    const menteeTxRes = await mentee.agent.get('/api/wallet/transactions');
    expect(menteeTxRes.status).toBe(200);
    const menteeTypes = menteeTxRes.body.data.transactions.map((t: { type: string }) => t.type);
    expect(menteeTypes).toEqual(['SESSION_PAYMENT', 'DEPOSIT']);

    // 3. Mentor completes session -> earns 95% (380,000)
    const compRes = await mentor.agent
      .post(`/api/bookings/${bookingId}/complete`)
      .set(CSRF_HEADER);
    expect(compRes.status).toBe(200);
    expect(compRes.body.data.mentorPayout).toBe(380000);
    expect(compRes.body.data.walletBalance).toBe(380000);

    // 4. Invalid IBAN rejected (422)
    const badWithdraw = await mentor.agent
      .post('/api/wallet/withdrawals')
      .set(CSRF_HEADER)
      .send({ amount: 100000, iban: 'INVALID', accountHolderName: 'سارا منتور' });
    expect(badWithdraw.status).toBe(422);

    // 5. Valid withdrawal request (200,000)
    const w1Res = await mentor.agent
      .post('/api/wallet/withdrawals')
      .set(CSRF_HEADER)
      .send({
        amount: 200000,
        iban: 'ir123456789012345678901234',
        accountHolderName: 'سارا منتور',
      });
    expect(w1Res.status).toBe(201);
    expect(w1Res.body.data.walletBalance).toBe(180000);
    expect(w1Res.body.data.withdrawal.iban).toBe('IR123456789012345678901234');
    const w1Id = w1Res.body.data.withdrawal.id;

    // 6. Admin rejects w1 -> full refund to mentor wallet + WITHDRAWAL_REFUND ledger
    const rejectRes = await admin.agent
      .post(`/api/admin/withdrawals/${w1Id}/reject`)
      .set(CSRF_HEADER)
      .send({ adminNote: 'شماره شبا با نام صاحب حساب همخوانی ندارد.' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.withdrawal.status).toBe('REJECTED');
    expect(rejectRes.body.data.refundedBalance).toBe(380000);

    // 7. Mentor submits w2 and admin approves
    const w2Res = await mentor.agent
      .post('/api/wallet/withdrawals')
      .set(CSRF_HEADER)
      .send({
        amount: 300000,
        iban: 'IR987654321098765432109876',
        accountHolderName: 'سارا منتور',
      });
    expect(w2Res.status).toBe(201);
    expect(w2Res.body.data.walletBalance).toBe(80000);

    const approveRes = await admin.agent
      .post(`/api/admin/withdrawals/${w2Res.body.data.withdrawal.id}/approve`)
      .set(CSRF_HEADER)
      .send({ adminNote: 'پایا انجام شد.' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.withdrawal.status).toBe('APPROVED');

    // Mentor ledger has all 4 events in reverse chronological order
    const mentorTxRes = await mentor.agent.get('/api/wallet/transactions');
    expect(mentorTxRes.status).toBe(200);
    const mentorTypes = mentorTxRes.body.data.transactions.map((t: { type: string }) => t.type);
    expect(mentorTypes).toEqual([
      'WITHDRAWAL_REQUEST',
      'WITHDRAWAL_REFUND',
      'WITHDRAWAL_REQUEST',
      'SESSION_PAYOUT',
    ]);
  });

  it('supports profile update, password change, email verification, and password reset', async () => {
    const user = await registerAndLogin(app, {
      email: 'account@peyroo.ir',
      fullName: 'علی اولیه',
    });

    // Update profile name
    const profRes = await user.agent
      .patch('/api/users/me/profile')
      .set(CSRF_HEADER)
      .send({ fullName: 'علی بهروز' });
    expect(profRes.status).toBe(200);
    expect(profRes.body.data.user.fullName).toBe('علی بهروز');

    // Email verification flow
    const reqVerifyRes = await user.agent
      .post('/api/users/me/request-email-verification')
      .set(CSRF_HEADER);
    expect(reqVerifyRes.status).toBe(200);
    const verifyToken = reqVerifyRes.body.data.devToken as string;
    expect(verifyToken).toBeTruthy();

    const verifyRes = await user.agent
      .post('/api/auth/verify-email')
      .set(CSRF_HEADER)
      .send({ token: verifyToken });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.user.emailVerified).toBe(true);

    // Change password with wrong current password -> 401
    const badChangeRes = await user.agent
      .post('/api/users/me/change-password')
      .set(CSRF_HEADER)
      .send({ currentPassword: 'WrongPassword1!', newPassword: 'NewPassword123!' });
    expect(badChangeRes.status).toBe(401);

    // Change password with valid current password -> 200
    const changeRes = await user.agent
      .post('/api/users/me/change-password')
      .set(CSRF_HEADER)
      .send({ currentPassword: 'Password123!', newPassword: 'NewPassword123!' });
    expect(changeRes.status).toBe(200);

    // Forgot & reset password flow
    const forgotRes = await user.agent
      .post('/api/auth/forgot-password')
      .set(CSRF_HEADER)
      .send({ email: 'account@peyroo.ir' });
    expect(forgotRes.status).toBe(200);
    const resetToken = forgotRes.body.data.devToken as string;
    expect(resetToken).toBeTruthy();

    const resetRes = await user.agent
      .post('/api/auth/reset-password')
      .set(CSRF_HEADER)
      .send({ token: resetToken, newPassword: 'ResetPassword999!' });
    expect(resetRes.status).toBe(200);

    // Login works with reset password and rejects old password
    const failLogin = await user.agent
      .post('/api/auth/login')
      .set(CSRF_HEADER)
      .send({ email: 'account@peyroo.ir', password: 'NewPassword123!' });
    expect(failLogin.status).toBe(401);

    const okLogin = await user.agent
      .post('/api/auth/login')
      .set(CSRF_HEADER)
      .send({ email: 'account@peyroo.ir', password: 'ResetPassword999!' });
    expect(okLogin.status).toBe(200);
  });

  it('provides admin user suspension, review moderation, analytics, audit logs, and rate limiting', async () => {
    const admin = await createAdminAgent();
    const mentor = await registerAndLogin(app, {
      email: 'mentor-mod@peyroo.ir',
      fullName: 'مهسا منتور',
    });
    const mentee = await registerAndLogin(app, {
      email: 'mentee-mod@peyroo.ir',
      fullName: 'نیما منتی',
    });

    const mentorActivation = await activateMentorForTest(mentor.user.id, {
      headline: 'توسعه‌دهنده فرانت‌اند',
      biography: 'ده سال تجربه طراحی سیستم‌های وب مدرن و مقیاس‌پذیر با تایپ‌اسکریپت.',
      expertiseTags: ['React', 'TypeScript'],
      baseSessionRate: 200000,
      currency: 'IRR',
      defaultMeetingUrl: 'https://meet.jit.si/peyroo-mod-test',
    });

    // Self-suspension forbidden
    const selfSuspend = await admin.agent
      .patch(`/api/admin/users/${admin.user.id}/status`)
      .set(CSRF_HEADER)
      .send({ status: 'SUSPENDED' });
    expect(selfSuspend.status).toBe(403);

    // Suspend & reactivate mentee
    const suspendRes = await admin.agent
      .patch(`/api/admin/users/${mentee.user.id}/status`)
      .set(CSRF_HEADER)
      .send({ status: 'SUSPENDED' });
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.data.user.status).toBe('SUSPENDED');

    const blockedMe = await mentee.agent.get('/api/users/me');
    expect(blockedMe.status).toBe(403);

    const reactivateRes = await admin.agent
      .patch(`/api/admin/users/${mentee.user.id}/status`)
      .set(CSRF_HEADER)
      .send({ status: 'ACTIVE' });
    expect(reactivateRes.status).toBe(200);

    // Create, pay, complete session, and submit review
    const slotRes = await mentor.agent
      .post('/api/slots')
      .set(CSRF_HEADER)
      .send({
        startTime: new Date(Date.now() + 4 * 60 * 60 * 1000).toISOString(),
        durationMinutes: 30,
        sessionRate: 200000,
      });
    const slotId = slotRes.body.data.slot.id;
    await mentee.agent.post('/api/users/me/wallet/deposit').set(CSRF_HEADER).send({ amount: 250000 });
    const bookingRes = await mentee.agent
      .post('/api/bookings')
      .set(CSRF_HEADER)
      .send({
        slotId,
        agenda: {
          topicObjective: 'بهینه‌سازی React',
          specificQuestions: 'چطور رندرهای اضافه را کم کنیم؟',
        },
      });
    const bookingId = bookingRes.body.data.bookingId;
    await mentee.agent.post('/api/payments/wallet').set(CSRF_HEADER).send({ bookingId });
    await mentor.agent.post(`/api/bookings/${bookingId}/complete`).set(CSRF_HEADER);

    const revRes = await mentee.agent
      .post('/api/reviews')
      .set(CSRF_HEADER)
      .send({ bookingId, starRating: 5, commentText: 'جلسه بسیار عالی و کاربردی بود.' });
    expect(revRes.status).toBe(201);
    const reviewId = revRes.body.data.review.id;

    // Admin lists and deletes the review, recalculating mentor rating to 0
    const listReviews = await admin.agent.get('/api/admin/reviews');
    expect(listReviews.status).toBe(200);
    expect(listReviews.body.data.reviews).toHaveLength(1);

    const delRev = await admin.agent
      .delete(`/api/admin/reviews/${reviewId}`)
      .set(CSRF_HEADER);
    expect(delRev.status).toBe(200);
    expect(delRev.body.data.mentorId).toBe(mentorActivation.mentorProfile.id);
    expect(delRev.body.data.mentorRating.totalReviewsCount).toBe(0);
    expect(delRev.body.data.mentorRating.averageRating).toBe(0);

    // Admin analytics
    const analyticsRes = await admin.agent.get('/api/admin/analytics');
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.users.total).toBe(3);
    expect(analyticsRes.body.data.bookings.completed).toBe(1);
    expect(analyticsRes.body.data.financials.grossSessionVolume).toBe(200000);
    expect(analyticsRes.body.data.financials.platformRevenue).toBe(10000);

    // Audit logs recorded moderation & suspension
    const auditRes = await admin.agent.get('/api/admin/audit-logs?limit=10');
    expect(auditRes.status).toBe(200);
    const actions = auditRes.body.data.logs.map((l: { action: string }) => l.action);
    expect(actions).toContain('REVIEW_DELETED');
    expect(actions).toContain('USER_STATUS_UPDATED');

    // Rate limiting enforcement (with X-Test-Rate-Limit: 1)
    let hit429 = false;
    for (let i = 0; i < 12; i += 1) {
      const attempt = await mentee.agent
        .post('/api/auth/login')
        .set({ ...CSRF_HEADER, 'X-Test-Rate-Limit': '1' })
        .send({ email: 'mentee-mod@peyroo.ir', password: 'wrong' });
      if (attempt.status === 429) {
        hit429 = true;
        expect(attempt.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
        expect(attempt.headers['retry-after']).toBeDefined();
        break;
      }
    }
    expect(hit429).toBe(true);
  });
});

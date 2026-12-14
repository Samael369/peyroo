import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { signWebhookPayload } from '../../src/modules/payment/payment.service.js';
import {
  activateMentorForTest,
  closeTestInfra,
  CSRF_HEADER,
  getTestApp,
  registerAndLogin,
  resetTestData,
  setupTestSchema,
} from './helpers.js';

const VALID_AGENDA = {
  topicObjective: 'Code architecture review of my Go backend repository',
  specificQuestions: 'How should I enforce clean module boundaries and avoid lock contention?',
  portfolioRepoUrl: 'https://github.com/student/peyroo-sample',
};

describe('Integration — Booking Concurrency (409), Self-Booking (403), HMAC Webhook, Policy A & Cancel', () => {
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

  async function setupMentorWithSlot(hoursAhead = 48) {
    const mentor = await registerAndLogin(app, {
      email: `mentor-${hoursAhead}@example.com`,
      fullName: 'Sara Rad',
    });

    await activateMentorForTest(mentor.user.id, {
      headline: 'Senior Backend Engineer',
      biography: 'Over 10 years building PostgreSQL and Go distributed backends.',
      expertiseTags: ['Backend', 'PostgreSQL'],
      baseSessionRate: 500000,
      currency: 'IRR',
      defaultMeetingUrl: 'https://meet.google.com/peyroo-secret-link',
    });

    const start = new Date(Date.now() + hoursAhead * 60 * 60 * 1000);
    start.setMinutes(0, 0, 0);

    const slotRes = await mentor.agent
      .post('/api/slots')
      .set(CSRF_HEADER)
      .send({ startTime: start.toISOString(), durationMinutes: 45 });
    expect(slotRes.status).toBe(201);

    return { mentor, slotId: slotRes.body.data.slot.id as string };
  }

  it('prevents self-booking (403), insufficient notice (422), and concurrent double-booking (1x 201, 1x 409)', async () => {
    const { mentor, slotId } = await setupMentorWithSlot(48);
    const { slotId: soonSlotId } = await setupMentorWithSlot(1); // only 1 hour ahead

    // Self-booking rejected (403)
    const selfRes = await mentor.agent
      .post('/api/bookings')
      .set(CSRF_HEADER)
      .send({ slotId, agenda: VALID_AGENDA });
    expect(selfRes.status).toBe(403);
    expect(selfRes.body.error.code).toBe('SELF_BOOKING_FORBIDDEN');

    const mentee1 = await registerAndLogin(app, { email: 'm1@example.com', fullName: 'Mentee 1' });
    const mentee2 = await registerAndLogin(app, { email: 'm2@example.com', fullName: 'Mentee 2' });

    // Notice < 2 hours rejected (422)
    const soonRes = await mentee1.agent
      .post('/api/bookings')
      .set(CSRF_HEADER)
      .send({ slotId: soonSlotId, agenda: VALID_AGENDA });
    expect(soonRes.status).toBe(422);
    expect(soonRes.body.error.code).toBe('INSUFFICIENT_NOTICE');

    // Concurrent booking race: exactly one succeeds (201) and one gets 409
    const [r1, r2] = await Promise.all([
      mentee1.agent.post('/api/bookings').set(CSRF_HEADER).send({ slotId, agenda: VALID_AGENDA }),
      mentee2.agent.post('/api/bookings').set(CSRF_HEADER).send({ slotId, agenda: VALID_AGENDA }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winner = r1.status === 201 ? r1 : r2;
    const winnerAgent = r1.status === 201 ? mentee1.agent : mentee2.agent;
    const loserAgent = r1.status === 201 ? mentee2.agent : mentee1.agent;
    const bookingId = winner.body.data.bookingId as string;

    expect(winner.body.data.pricing).toEqual({
      mentorFee: 475000,
      platformCommission: 25000,
      totalAmount: 500000,
      currency: 'IRR',
    });

    // While PENDING_PAYMENT, meetingUrl must remain masked (null)
    const pendingDetail = await winnerAgent.get(`/api/bookings/${bookingId}`);
    expect(pendingDetail.status).toBe(200);
    expect(pendingDetail.body.data.booking.meetingUrl).toBeNull();

    // Unrelated third party cannot read booking details (403)
    const thirdPartyDetail = await loserAgent.get(`/api/bookings/${bookingId}`);
    expect(thirdPartyDetail.status).toBe(403);
  });

  it('enforces HMAC signature (401), idempotent confirmation (200 + meetingUrl), and >=24h refund cancel', async () => {
    const { slotId } = await setupMentorWithSlot(48);
    const mentee = await registerAndLogin(app, { email: 'buyer@example.com', fullName: 'Buyer' });

    const bookRes = await mentee.agent
      .post('/api/bookings')
      .set(CSRF_HEADER)
      .send({ slotId, agenda: VALID_AGENDA });
    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.body.data.bookingId as string;

    const callbackBody = {
      bookingId,
      externalTxRef: 'MOCK-TX-1001',
      idempotencyKey: 'IDEMP-KEY-1001',
      status: 'SUCCESS',
      amountPaid: 500000,
      timestamp: new Date().toISOString(),
    };
    const rawBody = JSON.stringify(callbackBody);

    // Invalid HMAC rejected with 401
    const badSigRes = await request(app)
      .post('/api/payments/callback')
      .set('Content-Type', 'application/json')
      .set('X-Gateway-Signature', 'deadbeef')
      .send(rawBody);
    expect(badSigRes.status).toBe(401);

    // Valid HMAC confirms booking
    const validSig = signWebhookPayload(rawBody);
    const okRes = await request(app)
      .post('/api/payments/callback')
      .set('Content-Type', 'application/json')
      .set('X-Gateway-Signature', validSig)
      .send(rawBody);
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.bookingStatus).toBe('CONFIRMED');
    expect(okRes.body.data.idempotentReplay).toBe(false);

    // Duplicate callback replay is idempotent (200, no duplicate ledger rows)
    const replayRes = await request(app)
      .post('/api/payments/callback')
      .set('Content-Type', 'application/json')
      .set('X-Gateway-Signature', validSig)
      .send(rawBody);
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.data.idempotentReplay).toBe(true);

    // Confirmed participant can now see meetingUrl
    const confirmedDetail = await mentee.agent.get(`/api/bookings/${bookingId}`);
    expect(confirmedDetail.status).toBe(200);
    expect(confirmedDetail.body.data.booking.meetingUrl).toBe(
      'https://meet.google.com/peyroo-secret-link',
    );

    // Cancel >= 24h issues refund and reopens slot
    const cancelRes = await mentee.agent
      .post(`/api/bookings/${bookingId}/cancel`)
      .set(CSRF_HEADER);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data).toEqual({
      status: 'CANCELLED_REFUNDED',
      refundIssued: true,
    });
  });

  it('enforces Policy Option A when captured payment arrives after 15-minute expiration', async () => {
    const { slotId } = await setupMentorWithSlot(48);
    const mentee = await registerAndLogin(app, { email: 'late@example.com', fullName: 'Late Buyer' });

    const bookRes = await mentee.agent
      .post('/api/bookings')
      .set(CSRF_HEADER)
      .send({ slotId, agenda: VALID_AGENDA });
    const bookingId = bookRes.body.data.bookingId as string;

    // Force booking expiration in DB to simulate 15-minute timeout boundary
    const { pool } = await import('../../src/infrastructure/db/pool.js');
    await pool.query(
      `UPDATE peyroo_test.bookings SET expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1`,
      [bookingId],
    );

    const payload = {
      bookingId,
      externalTxRef: 'MOCK-TX-LATE-1',
      idempotencyKey: 'IDEMP-LATE-1',
      status: 'SUCCESS',
      amountPaid: 500000,
      timestamp: new Date().toISOString(),
    };
    const rawBody = JSON.stringify(payload);
    const sig = signWebhookPayload(rawBody);

    const res = await request(app)
      .post('/api/payments/callback')
      .set('Content-Type', 'application/json')
      .set('X-Gateway-Signature', sig)
      .send(rawBody);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('RESERVATION_EXPIRED_REFUNDED');

    // Verify ledger has both COMPLETED payment and linked REFUNDED cancellation_refund row
    const txRes = await pool.query<{ transaction_type: string; status: string; parent_transaction_id: string | null }>(
      `SELECT transaction_type, status, parent_transaction_id
       FROM peyroo_test.payment_transactions
       WHERE booking_id = $1
       ORDER BY created_at ASC`,
      [bookingId],
    );
    expect(txRes.rows).toHaveLength(2);
    expect(txRes.rows[0].transaction_type).toBe('SESSION_PAYMENT');
    expect(txRes.rows[0].status).toBe('COMPLETED');
    expect(txRes.rows[1].transaction_type).toBe('CANCELLATION_REFUND');
    expect(txRes.rows[1].status).toBe('REFUNDED');
    expect(txRes.rows[1].parent_transaction_id).not.toBeNull();
  });

  it('requires sufficient wallet balance, deducts balance on wallet pay, and refunds back to wallet on cancel', async () => {
    const { slotId } = await setupMentorWithSlot(48);
    const mentee = await registerAndLogin(app, { email: 'wallet-buyer@example.com', fullName: 'Wallet Buyer' });

    const bookRes = await mentee.agent
      .post('/api/bookings')
      .set(CSRF_HEADER)
      .send({ slotId, agenda: VALID_AGENDA });
    expect(bookRes.status).toBe(201);
    const bookingId = bookRes.body.data.bookingId as string;

    // 1. Zero balance cannot pay -> 422 INSUFFICIENT_WALLET_BALANCE, booking stays PENDING_PAYMENT
    const poorRes = await mentee.agent
      .post('/api/payments/wallet')
      .set(CSRF_HEADER)
      .send({ bookingId });
    expect(poorRes.status).toBe(422);
    expect(poorRes.body.error.code).toBe('INSUFFICIENT_WALLET_BALANCE');

    const stillPending = await mentee.agent.get(`/api/bookings/${bookingId}`);
    expect(stillPending.body.data.booking.status).toBe('PENDING_PAYMENT');

    // 2. Deposit 1,000,000 into wallet and retry wallet payment
    const depositRes = await mentee.agent
      .post('/api/users/me/wallet/deposit')
      .set(CSRF_HEADER)
      .send({ amount: 1000000 });
    expect(depositRes.status).toBe(200);
    expect(depositRes.body.data.walletBalance).toBe(1000000);

    const payRes = await mentee.agent
      .post('/api/payments/wallet')
      .set(CSRF_HEADER)
      .send({ bookingId });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.bookingStatus).toBe('CONFIRMED');
    expect(payRes.body.data.walletBalance).toBe(500000);

    // 3. Cancel >=24h refunds 500,000 back into wallet
    const cancelRes = await mentee.agent
      .post(`/api/bookings/${bookingId}/cancel`)
      .set(CSRF_HEADER);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data).toEqual({
      status: 'CANCELLED_REFUNDED',
      refundIssued: true,
    });

    const meRes = await mentee.agent.get('/api/users/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.walletBalance).toBe(1000000);
  });

  it('holds mentor payout in escrow until completion, then credits shared wallet on manual complete and after end_time', async () => {
    const { mentor, slotId } = await setupMentorWithSlot(48);
    const mentee = await registerAndLogin(app, { email: 'escrow-mentee@example.com', fullName: 'Escrow Mentee' });

    // Create a second slot for the same mentor 72h ahead
    const start2 = new Date(Date.now() + 72 * 60 * 60 * 1000);
    start2.setMinutes(0, 0, 0);
    const slot2Res = await mentor.agent
      .post('/api/slots')
      .set(CSRF_HEADER)
      .send({ startTime: start2.toISOString(), durationMinutes: 45 });
    expect(slot2Res.status).toBe(201);
    const slotId2 = slot2Res.body.data.slot.id as string;

    // Mentee deposits 2,000,000 and pays for both bookings (500,000 each => mentorFee 475,000 each)
    await mentee.agent.post('/api/users/me/wallet/deposit').set(CSRF_HEADER).send({ amount: 2000000 });

    const b1Res = await mentee.agent
      .post('/api/bookings')
      .set(CSRF_HEADER)
      .send({ slotId, agenda: VALID_AGENDA });
    expect(b1Res.status).toBe(201);
    const bookingId1 = b1Res.body.data.bookingId as string;

    const b2Res = await mentee.agent
      .post('/api/bookings')
      .set(CSRF_HEADER)
      .send({ slotId: slotId2, agenda: VALID_AGENDA });
    expect(b2Res.status).toBe(201);
    const bookingId2 = b2Res.body.data.bookingId as string;

    expect((await mentee.agent.post('/api/payments/wallet').set(CSRF_HEADER).send({ bookingId: bookingId1 })).status).toBe(200);
    expect((await mentee.agent.post('/api/payments/wallet').set(CSRF_HEADER).send({ bookingId: bookingId2 })).status).toBe(200);

    // While CONFIRMED (in escrow), mentor's shared wallet balance remains 0
    const mentorBeforeRes = await mentor.agent.get('/api/users/me');
    expect(mentorBeforeRes.status).toBe(200);
    expect(mentorBeforeRes.body.data.user.walletBalance).toBe(0);

    // Mentee cannot mark booking completed (403 OWNERSHIP_VIOLATION)
    const menteeCompleteRes = await mentee.agent
      .post(`/api/bookings/${bookingId1}/complete`)
      .set(CSRF_HEADER);
    expect(menteeCompleteRes.status).toBe(403);
    expect(menteeCompleteRes.body.error.code).toBe('OWNERSHIP_VIOLATION');

    // Mentor manually marks booking 1 completed => receives 475,000 into shared wallet
    const completeRes = await mentor.agent
      .post(`/api/bookings/${bookingId1}/complete`)
      .set(CSRF_HEADER);
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.data).toEqual({
      status: 'COMPLETED',
      mentorPayout: 475000,
      walletBalance: 475000,
    });

    // Re-completing returns 409 and does not double-credit
    const doubleCompleteRes = await mentor.agent
      .post(`/api/bookings/${bookingId1}/complete`)
      .set(CSRF_HEADER);
    expect(doubleCompleteRes.status).toBe(409);

    const mentorMidRes = await mentor.agent.get('/api/users/me');
    expect(mentorMidRes.body.data.user.walletBalance).toBe(475000);

    // Backdate slot 2 past end_time and verify automatic settlement via GET /api/users/me
    const { pool } = await import('../../src/infrastructure/db/pool.js');
    await pool.query(
      `UPDATE peyroo_test.availability_slots
       SET start_time = NOW() - INTERVAL '46 minutes', end_time = NOW() - INTERVAL '1 minute'
       WHERE id = $1`,
      [slotId2],
    );

    const mentorAutoRes = await mentor.agent.get('/api/users/me');
    expect(mentorAutoRes.status).toBe(200);
    expect(mentorAutoRes.body.data.user.walletBalance).toBe(950000);

    // Idempotent on subsequent GET /api/users/me
    const mentorStableRes = await mentor.agent.get('/api/users/me');
    expect(mentorStableRes.body.data.user.walletBalance).toBe(950000);
  });

  it('replaces placeholder meetingUrl with Jitsi Meet link and emits bilateral notifications with read-all', async () => {
    const mentor = await registerAndLogin(app, { email: 'jitsi-mentor@example.com', fullName: 'Jitsi Mentor' });
    await activateMentorForTest(mentor.user.id, {
      headline: 'Principal Systems Architect',
      biography: 'Over 10 years designing high-throughput backend services and databases.',
      expertiseTags: ['Backend', 'PostgreSQL'],
      baseSessionRate: 400000,
      currency: 'IRR',
      defaultMeetingUrl: 'https://meet.google.com/peyroo-room',
    });

    const start = new Date(Date.now() + 48 * 60 * 60 * 1000);
    start.setMinutes(0, 0, 0);
    const slotRes = await mentor.agent
      .post('/api/slots')
      .set(CSRF_HEADER)
      .send({ startTime: start.toISOString(), durationMinutes: 45 });
    expect(slotRes.status).toBe(201);
    const slotId = slotRes.body.data.slot.id as string;

    const mentee = await registerAndLogin(app, { email: 'jitsi-mentee@example.com', fullName: 'Jitsi Mentee' });
    await mentee.agent.post('/api/users/me/wallet/deposit').set(CSRF_HEADER).send({ amount: 1000000 });

    const bookRes = await mentee.agent
      .post('/api/bookings')
      .set(CSRF_HEADER)
      .send({ slotId, agenda: VALID_AGENDA });
    const bookingId = bookRes.body.data.bookingId as string;

    const payRes = await mentee.agent
      .post('/api/payments/wallet')
      .set(CSRF_HEADER)
      .send({ bookingId });
    expect(payRes.status).toBe(200);

    // Placeholder URL resolves to a working Jitsi Meet room URL
    const detailRes = await mentee.agent.get(`/api/bookings/${bookingId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.booking.meetingUrl).toMatch(/^https:\/\/meet\.jit\.si\/peyroo-/);

    // Both mentor and mentee receive BOOKING_CONFIRMED notifications
    const mentorNotifsBefore = await mentor.agent.get('/api/notifications');
    expect(mentorNotifsBefore.status).toBe(200);
    expect(mentorNotifsBefore.body.data.unreadCount).toBe(1);
    expect(mentorNotifsBefore.body.data.notifications[0].type).toBe('BOOKING_CONFIRMED');
    expect(mentorNotifsBefore.body.data.notifications[0].body).toContain('لینک میت');

    // Mentor updates slot meeting URL -> booking detail updates & mentee receives MEETING_LINK_UPDATED
    const updateUrlRes = await mentor.agent
      .patch(`/api/slots/${slotId}/meeting-url`)
      .set(CSRF_HEADER)
      .send({ meetingUrl: 'https://meet.google.com/abc-defg-hij' });
    expect(updateUrlRes.status).toBe(200);
    expect(updateUrlRes.body.data.slot.meetingUrl).toBe('https://meet.google.com/abc-defg-hij');

    const updatedBookingDetail = await mentee.agent.get(`/api/bookings/${bookingId}`);
    expect(updatedBookingDetail.body.data.booking.meetingUrl).toBe('https://meet.google.com/abc-defg-hij');

    const menteeNotifsBefore = await mentee.agent.get('/api/notifications');
    expect(menteeNotifsBefore.status).toBe(200);
    expect(menteeNotifsBefore.body.data.unreadCount).toBe(2);
    expect(menteeNotifsBefore.body.data.notifications[0].type).toBe('MEETING_LINK_UPDATED');

    // Cancelling by mentee emits BOOKING_CANCELLED notification for mentor
    const cancelRes = await mentee.agent
      .post(`/api/bookings/${bookingId}/cancel`)
      .set(CSRF_HEADER);
    expect(cancelRes.status).toBe(200);

    const mentorNotifsAfterCancel = await mentor.agent.get('/api/notifications');
    expect(mentorNotifsAfterCancel.body.data.unreadCount).toBe(2);
    expect(mentorNotifsAfterCancel.body.data.notifications[0].type).toBe('BOOKING_CANCELLED');

    // Mark all read clears unreadCount back to 0
    const readAllRes = await mentor.agent
      .post('/api/notifications/read-all')
      .set(CSRF_HEADER);
    expect(readAllRes.status).toBe(200);
    expect(readAllRes.body.data.unreadCount).toBe(0);

    const mentorNotifsAfterReadAll = await mentor.agent.get('/api/notifications');
    expect(mentorNotifsAfterReadAll.body.data.unreadCount).toBe(0);
  });

  it('sends review reminder on session completion, submits review, updates mentor rating, and blocks duplicates', async () => {
    const { mentor, slotId } = await setupMentorWithSlot(48);
    const mentee = await registerAndLogin(app, { email: 'reviewer@example.com', fullName: 'Ali Reviewer' });
    await mentee.agent.post('/api/users/me/wallet/deposit').set(CSRF_HEADER).send({ amount: 1000000 });

    const bookRes = await mentee.agent
      .post('/api/bookings')
      .set(CSRF_HEADER)
      .send({ slotId, agenda: VALID_AGENDA });
    const bookingId = bookRes.body.data.bookingId as string;
    await mentee.agent.post('/api/payments/wallet').set(CSRF_HEADER).send({ bookingId });

    // Backdate slot past end_time so settleCompletedSessions marks COMPLETED and sends REVIEW_REMINDER
    const { pool } = await import('../../src/infrastructure/db/pool.js');
    await pool.query(
      `UPDATE peyroo_test.availability_slots
       SET start_time = NOW() - INTERVAL '46 minutes', end_time = NOW() - INTERVAL '1 minute'
       WHERE id = $1`,
      [slotId],
    );

    const menteeNotifs = await mentee.agent.get('/api/notifications');
    // Trigger settlement via my-sessions first, then inspect notifications
    const sessionsRes = await mentee.agent.get('/api/bookings/my-sessions?mode=mentee');
    expect(sessionsRes.status).toBe(200);
    const completedBooking = sessionsRes.body.data.bookings[0];
    expect(completedBooking.status).toBe('COMPLETED');
    expect(completedBooking.hasReview).toBe(false);
    const mentorId = completedBooking.mentorId as string;

    const afterSettleNotifs = await mentee.agent.get('/api/notifications');
    expect(afterSettleNotifs.body.data.notifications[0].type).toBe('REVIEW_REMINDER');
    expect(afterSettleNotifs.body.data.notifications[0].body).toContain('لطفاً امتیاز و نظر خود را');
    expect(menteeNotifs.status).toBe(200);

    // Submit 5-star review
    const revRes = await mentee.agent
      .post('/api/reviews')
      .set(CSRF_HEADER)
      .send({
        bookingId,
        starRating: 5,
        commentText: 'جلسه بسیار دقیق و کاربردی بود و تمام گلوگاه‌ها بررسی شد.',
      });
    expect(revRes.status).toBe(201);
    expect(revRes.body.data.mentorRating).toEqual({
      averageRating: 5,
      totalReviewsCount: 1,
    });

    // Public mentor reviews endpoint lists the review
    const publicReviewsRes = await mentee.agent.get(`/api/mentors/${mentorId}/reviews`);
    expect(publicReviewsRes.status).toBe(200);
    expect(publicReviewsRes.body.data.reviews).toHaveLength(1);
    expect(publicReviewsRes.body.data.reviews[0].starRating).toBe(5);

    // Booking now reports hasReview: true and exposes attached review to both mentee and mentor
    const afterSessionsRes = await mentee.agent.get('/api/bookings/my-sessions?mode=mentee');
    expect(afterSessionsRes.body.data.bookings[0].hasReview).toBe(true);

    const mentorSessionsRes = await mentor.agent.get('/api/bookings/my-sessions?mode=mentor');
    expect(mentorSessionsRes.status).toBe(200);
    expect(mentorSessionsRes.body.data.bookings[0].review).toMatchObject({
      starRating: 5,
      commentText: 'جلسه بسیار دقیق و کاربردی بود و تمام گلوگاه‌ها بررسی شد.',
    });

    // Duplicate review rejected with 409 REVIEW_ALREADY_SUBMITTED
    const dupRes = await mentee.agent
      .post('/api/reviews')
      .set(CSRF_HEADER)
      .send({ bookingId, starRating: 4, commentText: 'Duplicate attempt' });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('REVIEW_ALREADY_SUBMITTED');
  });
});

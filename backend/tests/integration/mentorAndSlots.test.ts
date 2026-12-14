import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  activateMentorForTest,
  closeTestInfra,
  CSRF_HEADER,
  getTestApp,
  registerAndLogin,
  resetTestData,
  setupTestSchema,
} from './helpers.js';

describe('Integration — Mentor Capability, Slot Overlap (409), BOLA Ownership (403) & Privacy', () => {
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

  it('enforces mentor capability guard, GiST slot collision (409), BOLA delete (403), and meetingUrl masking', async () => {
    const mentorA = await registerAndLogin(app, {
      email: 'mentorA@example.com',
      fullName: 'Sara Rad',
    });
    const mentorB = await registerAndLogin(app, {
      email: 'mentorB@example.com',
      fullName: 'Ali Rezaei',
    });

    const futureStart = new Date(Date.now() + 48 * 60 * 60 * 1000);
    futureStart.setMinutes(0, 0, 0);

    // Non-mentor cannot publish slots (403)
    const unauthSlotRes = await mentorA.agent
      .post('/api/slots')
      .set(CSRF_HEADER)
      .send({ startTime: futureStart.toISOString(), durationMinutes: 45 });
    expect(unauthSlotRes.status).toBe(403);
    expect(unauthSlotRes.body.error.code).toBe('MENTOR_CAPABILITY_REQUIRED');

    // Non-admin user cannot self-activate mentor capability via API (403 ADMIN_REQUIRED)
    const bypassRes = await mentorA.agent
      .post('/api/users/me/mentor-profile')
      .set(CSRF_HEADER)
      .send({
        headline: 'Senior Backend Engineer',
        biography: 'Over 10 years building PostgreSQL and Go distributed backends.',
        expertiseTags: ['Backend', 'PostgreSQL'],
        baseSessionRate: 500000,
        currency: 'IRR',
        defaultMeetingUrl: 'https://meet.google.com/secret-sara-room',
      });
    expect(bypassRes.status).toBe(403);
    expect(bypassRes.body.error.code).toBe('ADMIN_REQUIRED');

    // Activate Mentor A profile via test helper (simulating admin approval)
    const activatedA = await activateMentorForTest(mentorA.user.id, {
      headline: 'Senior Backend Engineer',
      biography: 'Over 10 years building PostgreSQL and Go distributed backends.',
      expertiseTags: ['Backend', 'PostgreSQL'],
      baseSessionRate: 500000,
      currency: 'IRR',
      defaultMeetingUrl: 'https://meet.google.com/secret-sara-room',
    });
    const mentorAId = activatedA.mentorProfile.id as string;

    // Activate Mentor B profile
    await activateMentorForTest(mentorB.user.id, {
      headline: 'Frontend Architect',
      biography: 'Building accessible TypeScript and React design systems for teams.',
      expertiseTags: ['Frontend', 'React'],
      baseSessionRate: 400000,
      currency: 'IRR',
      defaultMeetingUrl: 'https://meet.google.com/secret-ali-room',
    });

    // Mentor A publishes a 45-min slot
    const slot1Res = await mentorA.agent
      .post('/api/slots')
      .set(CSRF_HEADER)
      .send({ startTime: futureStart.toISOString(), durationMinutes: 45 });
    expect(slot1Res.status).toBe(201);
    const slot1Id = slot1Res.body.data.slot.id as string;

    // Overlapping slot (starts 15 mins later) fails with 409 SLOT_COLLISION via GiST exclusion
    const overlappingStart = new Date(futureStart.getTime() + 15 * 60 * 1000);
    const overlapRes = await mentorA.agent
      .post('/api/slots')
      .set(CSRF_HEADER)
      .send({ startTime: overlappingStart.toISOString(), durationMinutes: 30 });
    expect(overlapRes.status).toBe(409);
    expect(overlapRes.body.error.code).toBe('SLOT_COLLISION');

    // Public mentor catalog & detail strictly omit meetingUrl (NFR-005)
    const catalogRes = await request(app).get('/api/mentors?tag=backend');
    expect(catalogRes.status).toBe(200);
    expect(catalogRes.body.data.mentors).toHaveLength(1);
    expect(catalogRes.body.data.mentors[0].defaultMeetingUrl).toBeUndefined();

    const detailRes = await request(app).get(`/api/mentors/${mentorAId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.openSlots).toHaveLength(1);
    expect(detailRes.body.data.openSlots[0].meetingUrl).toBeUndefined();

    // Mentor B cannot delete Mentor A's slot (403 OWNERSHIP_VIOLATION)
    const bolaDelete = await mentorB.agent
      .delete(`/api/slots/${slot1Id}`)
      .set(CSRF_HEADER);
    expect(bolaDelete.status).toBe(403);
    expect(bolaDelete.body.error.code).toBe('OWNERSHIP_VIOLATION');

    // Mentor A can delete own OPEN slot (200)
    const ownDelete = await mentorA.agent
      .delete(`/api/slots/${slot1Id}`)
      .set(CSRF_HEADER);
    expect(ownDelete.status).toBe(200);
    expect(ownDelete.body.data.slot.status).toBe('CANCELLED');
  });

  it('purges cancelled slots older than 30 days only when unreferenced by bookings', async () => {
    const { pool } = await import('../../src/infrastructure/db/pool.js');
    const { purgeOldCancelledSlots } = await import('../../src/modules/slot/slot.repository.js');

    const mentor = await registerAndLogin(app, {
      email: 'retention-mentor@example.com',
      fullName: 'Retention Mentor',
    });
    const mentee = await registerAndLogin(app, {
      email: 'retention-mentee@example.com',
      fullName: 'Retention Mentee',
    });

    await activateMentorForTest(mentor.user.id, {
      headline: 'Principal Systems Engineer',
      biography: 'More than 10 years architecting PostgreSQL and distributed platforms.',
      expertiseTags: ['Backend', 'PostgreSQL', 'Architecture'],
      baseSessionRate: 400000,
      currency: 'IRR',
      defaultMeetingUrl: 'https://meet.google.com/retention-room',
    });

    const baseTime = Date.now() + 72 * 60 * 60 * 1000;
    const makeSlot = async (offsetHours: number) => {
      const start = new Date(baseTime + offsetHours * 60 * 60 * 1000);
      start.setMinutes(0, 0, 0);
      const res = await mentor.agent
        .post('/api/slots')
        .set(CSRF_HEADER)
        .send({ startTime: start.toISOString(), durationMinutes: 45 });
      expect(res.status).toBe(201);
      return res.body.data.slot.id as string;
    };

    const oldUnreferencedId = await makeSlot(0);
    const oldBookedId = await makeSlot(2);
    const recentCancelledId = await makeSlot(4);
    const openSlotId = await makeSlot(6);

    // Cancel oldUnreferenced and recentCancelled
    await mentor.agent.delete(`/api/slots/${oldUnreferencedId}`).set(CSRF_HEADER);
    await mentor.agent.delete(`/api/slots/${recentCancelledId}`).set(CSRF_HEADER);

    // Insert a cancelled booking referencing oldBookedId and mark oldBookedId CANCELLED
    await pool.query(
      `INSERT INTO peyroo_test.bookings (slot_id, mentee_id, status)
       VALUES ($1, $2, 'EXPIRED')`,
      [oldBookedId, mentee.user.id],
    );
    await pool.query(
      `UPDATE peyroo_test.availability_slots
       SET status = 'CANCELLED', updated_at = NOW() - INTERVAL '35 days'
       WHERE id IN ($1, $2)`,
      [oldUnreferencedId, oldBookedId],
    );

    const purgedCount = await purgeOldCancelledSlots(30);
    expect(purgedCount).toBe(1);

    const remaining = await pool.query<{ id: string }>(
      `SELECT id FROM peyroo_test.availability_slots ORDER BY start_time ASC`,
    );
    const remainingIds = remaining.rows.map((r) => r.id);
    expect(remainingIds).not.toContain(oldUnreferencedId);
    expect(remainingIds).toContain(oldBookedId);
    expect(remainingIds).toContain(recentCancelledId);
    expect(remainingIds).toContain(openSlotId);
  });

  it('hides <2h slots from public mentor endpoints and auto-expires past unbooked OPEN slots', async () => {
    const { pool } = await import('../../src/infrastructure/db/pool.js');

    const mentor = await registerAndLogin(app, {
      email: 'cutoff-mentor@example.com',
      fullName: 'Cutoff Mentor',
    });

    const activated = await activateMentorForTest(mentor.user.id, {
      headline: 'Senior Architecture Mentor',
      biography: 'More than 10 years building scalable web services and event-driven systems.',
      expertiseTags: ['Backend', 'Architecture', 'NodeJS'],
      baseSessionRate: 450000,
      currency: 'IRR',
      defaultMeetingUrl: 'https://meet.google.com/cutoff-room',
    });
    const mentorId = activated.mentorProfile.id as string;

    const createSlotAtOffset = async (offsetMinutes: number) => {
      const start = new Date(Date.now() + offsetMinutes * 60 * 1000);
      const res = await mentor.agent
        .post('/api/slots')
        .set(CSRF_HEADER)
        .send({ startTime: start.toISOString(), durationMinutes: 45 });
      expect(res.status).toBe(201);
      return res.body.data.slot.id as string;
    };

    const tooSoonSlotId = await createSlotAtOffset(60); // 1h ahead (< 2h cutoff)
    const bookableSlotId = await createSlotAtOffset(240); // 4h ahead (> 2h cutoff)
    const pastSlotId = await createSlotAtOffset(10); // created in future, then backdated to past

    await pool.query(
      `UPDATE peyroo_test.availability_slots
       SET start_time = NOW() - INTERVAL '10 minutes', end_time = NOW() + INTERVAL '35 minutes'
       WHERE id = $1`,
      [pastSlotId],
    );

    // Public endpoints omit <2h slot and past slot, showing only bookable 4h slot
    const catalogRes = await request(app).get('/api/mentors');
    expect(catalogRes.status).toBe(200);
    expect(catalogRes.body.data.mentors[0].nextAvailableSlot).toBeDefined();

    const detailRes = await request(app).get(`/api/mentors/${mentorId}`);
    expect(detailRes.status).toBe(200);
    const openIds = (detailRes.body.data.openSlots as Array<{ id: string }>).map((s) => s.id);
    expect(openIds).toEqual([bookableSlotId]);
    expect(openIds).not.toContain(tooSoonSlotId);

    // Mentor fetching /api/slots/my-slots triggers auto-expiration of past unbooked OPEN slot
    const mySlotsRes = await mentor.agent.get('/api/slots/my-slots');
    expect(mySlotsRes.status).toBe(200);
    const mySlots = mySlotsRes.body.data.slots as Array<{ id: string; status: string }>;
    expect(mySlots.find((s) => s.id === pastSlotId)?.status).toBe('CANCELLED');
    expect(mySlots.find((s) => s.id === tooSoonSlotId)?.status).toBe('OPEN');
    expect(mySlots.find((s) => s.id === bookableSlotId)?.status).toBe('OPEN');
  });
});

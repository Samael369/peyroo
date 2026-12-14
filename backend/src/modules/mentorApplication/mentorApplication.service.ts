import crypto from 'node:crypto';
import { withTransaction } from '../../infrastructure/db/pool.js';
import { recordAuditLog } from '../../shared/auditLog.js';
import { ConflictError, NotFoundError } from '../../shared/errors.js';
import { enableMentorCapability } from '../mentor/mentor.repository.js';
import { notifyUser } from '../notification/notification.service.js';
import {
  MentorApplicationStatus,
  UpsertApplicationInput,
  countApplicationsByStatus,
  findApplicationById,
  findApplicationByUserId,
  listApplications,
  serializeMentorApplication,
  updateApplicationReview,
  upsertMentorProfileFromApplication,
  upsertPendingApplication,
} from './mentorApplication.repository.js';

function generateTrackingCode(userId: string): string {
  const digest = crypto.createHash('sha256').update(userId).digest('hex');
  const num = 10000 + (parseInt(digest.slice(0, 8), 16) % 90000);
  return `PEY-MTR-${num}`;
}

export async function submitMentorApplication(
  userId: string,
  isMentorEnabled: boolean,
  input: UpsertApplicationInput,
) {
  if (isMentorEnabled) {
    throw new ConflictError('ALREADY_MENTOR', 'پروفایل منتور شما از قبل تایید و فعال شده است.');
  }

  const existing = await findApplicationByUserId(userId);
  const trackingCode = existing?.tracking_code ?? generateTrackingCode(userId);
  const saved = await upsertPendingApplication(userId, trackingCode, input);

  return {
    application: serializeMentorApplication(saved),
  };
}

export async function getMyMentorApplication(userId: string) {
  const app = await findApplicationByUserId(userId);
  return {
    application: app ? serializeMentorApplication(app) : null,
  };
}

export async function listAdminMentorApplications(status?: MentorApplicationStatus) {
  const [applications, counts] = await Promise.all([
    listApplications(status),
    countApplicationsByStatus(),
  ]);
  return {
    applications: applications.map(serializeMentorApplication),
    counts,
  };
}

export async function approveMentorApplication(
  applicationId: string,
  adminUserId: string,
  adminNotes?: string,
  ipAddress?: string | null,
) {
  const updated = await withTransaction(async (client) => {
    const existing = await findApplicationById(applicationId, client, true);
    if (!existing) {
      throw new NotFoundError('APPLICATION_NOT_FOUND', 'درخواست مربی‌گری مورد نظر یافت نشد.');
    }
    if (existing.status === 'APPROVED') {
      throw new ConflictError('APPLICATION_ALREADY_APPROVED', 'این درخواست پیش‌تر تایید شده است.');
    }

    const approved = await updateApplicationReview(
      applicationId,
      'APPROVED',
      adminUserId,
      adminNotes?.trim() || null,
      client,
    );
    await upsertMentorProfileFromApplication(approved, client);
    await enableMentorCapability(approved.user_id, client);
    await recordAuditLog(
      {
        actorId: adminUserId,
        action: 'MENTOR_APPLICATION_APPROVED',
        targetType: 'mentor_application',
        targetId: approved.id,
        metadata: { applicantUserId: approved.user_id, adminNotes: adminNotes?.trim() || null },
        ipAddress: ipAddress ?? null,
      },
      client,
    );
    return approved;
  });

  await notifyUser({
    userId: updated.user_id,
    type: 'MENTOR_APPROVED',
    title: 'درخواست مربی‌گری شما تایید شد',
    body: 'پروفایل منتور شما فعال شد و اکنون می‌توانید زمان‌های آزاد خود را در میز کار منتشر کنید.',
    linkUrl: '/dashboard',
  });

  return {
    application: serializeMentorApplication(updated),
  };
}

export async function rejectMentorApplication(
  applicationId: string,
  adminUserId: string,
  adminNotes?: string,
  ipAddress?: string | null,
) {
  const updated = await withTransaction(async (client) => {
    const existing = await findApplicationById(applicationId, client, true);
    if (!existing) {
      throw new NotFoundError('APPLICATION_NOT_FOUND', 'درخواست مربی‌گری مورد نظر یافت نشد.');
    }
    if (existing.status === 'APPROVED') {
      throw new ConflictError(
        'APPLICATION_ALREADY_APPROVED',
        'درخواست تاییدشده امکان رد شدن ندارد.',
      );
    }

    const rejected = await updateApplicationReview(
      applicationId,
      'REJECTED',
      adminUserId,
      adminNotes?.trim() || null,
      client,
    );
    await recordAuditLog(
      {
        actorId: adminUserId,
        action: 'MENTOR_APPLICATION_REJECTED',
        targetType: 'mentor_application',
        targetId: rejected.id,
        metadata: { applicantUserId: rejected.user_id, adminNotes: adminNotes?.trim() || null },
        ipAddress: ipAddress ?? null,
      },
      client,
    );
    return rejected;
  });

  await notifyUser({
    userId: updated.user_id,
    type: 'MENTOR_REJECTED',
    title: 'درخواست مربی‌گری نیاز به بازنگری دارد',
    body: 'ادمین درخواست شما را بررسی کرد. لطفاً یادداشت ادمین را در فرم ثبت‌نام مشاهده و اطلاعات را اصلاح کنید.',
    linkUrl: '/become-mentor',
  });

  return {
    application: serializeMentorApplication(updated),
  };
}

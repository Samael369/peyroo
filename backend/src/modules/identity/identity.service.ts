import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { withTransaction } from '../../infrastructure/db/pool.js';
import { delKey, getExValue, revokeToken, setExValue } from '../../infrastructure/redis/client.js';
import { listAuditLogs, recordAuditLog } from '../../shared/auditLog.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from '../../shared/errors.js';
import { sendTransactionalEmail } from '../../shared/mailer.js';
import { AuthenticatedUser, OperationalMode, UserStatus } from '../../shared/types.js';
import { findMentorProfileByUserId, serializeMentorProfile } from '../mentor/mentor.repository.js';
import { settleCompletedSessions } from '../booking/booking.service.js';
import {
  findApplicationByUserId,
  serializeMentorApplication,
} from '../mentorApplication/mentorApplication.repository.js';
import { insertWalletTransaction } from '../wallet/wallet.repository.js';
import {
  countAdminUsers,
  createUser,
  creditUserWallet,
  findUserByEmail,
  findUserById,
  getAdminPlatformAnalytics,
  listUsersForAdmin,
  markUserEmailVerified,
  updateUserAccountStatus,
  updateUserAdminFlag,
  updateUserPasswordHash,
  updateUserProfile,
  UserAccountRecord,
} from './identity.repository.js';

const BCRYPT_ROUNDS = 10;
const SESSION_TTL_SECONDS = 24 * 60 * 60;

export function serializeUser(row: UserAccountRecord | AuthenticatedUser) {
  if ('full_name' in row) {
    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      status: row.status,
      isMenteeEnabled: row.is_mentee_enabled,
      isMentorEnabled: row.is_mentor_enabled,
      isAdmin: row.is_admin,
      walletBalance: row.wallet_balance,
      emailVerified: row.email_verified,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    };
  }
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    status: row.status,
    isMenteeEnabled: row.isMenteeEnabled,
    isMentorEnabled: row.isMentorEnabled,
    isAdmin: row.isAdmin,
    walletBalance: row.walletBalance,
    emailVerified: row.emailVerified ?? false,
  };
}

export async function registerUser(input: { email: string; password: string; fullName: string }) {
  const existing = await findUserByEmail(input.email);
  if (existing) {
    throw new ConflictError('EMAIL_EXISTS', 'حساب کاربری با این ایمیل قبلاً ثبت شده است.', 'email');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const created = await createUser({
    email: input.email,
    passwordHash,
    fullName: input.fullName,
  });

  return { user: serializeUser(created) };
}

export async function loginUser(input: { email: string; password: string }) {
  const user = await findUserByEmail(input.email);
  if (!user) {
    throw new UnauthorizedError('INVALID_CREDENTIALS', 'ایمیل یا رمز عبور اشتباه است.');
  }

  const matches = await bcrypt.compare(input.password, user.password_hash);
  if (!matches) {
    throw new UnauthorizedError('INVALID_CREDENTIALS', 'ایمیل یا رمز عبور اشتباه است.');
  }

  if (user.status === 'SUSPENDED') {
    throw new ForbiddenError('ACCOUNT_SUSPENDED', 'حساب کاربری شما مسدود شده است.');
  }

  const jti = crypto.randomUUID();
  const token = jwt.sign(
    { sub: user.id, email: user.email, jti },
    env.JWT_SECRET,
    {
      algorithm: 'HS256',
      issuer: 'peyroo-api',
      audience: 'peyroo-web',
      expiresIn: SESSION_TTL_SECONDS,
    },
  );

  return {
    token,
    user: serializeUser(user),
  };
}

export async function logoutUser(user: AuthenticatedUser): Promise<void> {
  const remainingSeconds = Math.max(1, user.exp - Math.floor(Date.now() / 1000));
  await revokeToken(user.jti, remainingSeconds);
}

export async function getCurrentUser(user: AuthenticatedUser, requestedMode?: string) {
  const settledCount = await settleCompletedSessions();
  const [freshUser, mentorRow, appRow] = await Promise.all([
    settledCount > 0 ? findUserById(user.id) : Promise.resolve(null),
    user.isMentorEnabled ? findMentorProfileByUserId(user.id) : Promise.resolve(null),
    findApplicationByUserId(user.id),
  ]);
  const activeMode: OperationalMode =
    requestedMode === 'MENTOR' && user.isMentorEnabled ? 'MENTOR' : 'MENTEE';

  return {
    user: serializeUser(freshUser ?? user),
    activeMode,
    mentorProfile: mentorRow ? serializeMentorProfile(mentorRow, true) : null,
    mentorApplication: appRow ? serializeMentorApplication(appRow) : null,
  };
}

export function switchActiveMode(user: AuthenticatedUser, activeMode: OperationalMode) {
  if (activeMode === 'MENTOR' && !user.isMentorEnabled) {
    throw new ForbiddenError(
      'MENTOR_CAPABILITY_REQUIRED',
      'پیش از تغییر به حالت منتور، ابتدا باید پروفایل مربی‌گری شما تایید و فعال شود.',
    );
  }
  return { activeMode };
}

export async function listAdminUsers(searchQuery?: string) {
  const rows = await listUsersForAdmin(searchQuery);
  return {
    users: rows.map(serializeUser),
  };
}

export async function setUserAdminRole(
  actingAdminId: string,
  targetUserId: string,
  isAdmin: boolean,
  ipAddress?: string | null,
) {
  if (actingAdminId === targetUserId && !isAdmin) {
    throw new ForbiddenError(
      'CANNOT_REVOKE_SELF_ADMIN',
      'امکان لغو دسترسی ادمین خودتان وجود ندارد.',
    );
  }

  const updated = await withTransaction(async (client) => {
    const target = await findUserById(targetUserId, client);
    if (!target) {
      throw new NotFoundError('USER_NOT_FOUND', 'کاربر مورد نظر یافت نشد.');
    }

    if (!isAdmin && target.is_admin) {
      const adminCount = await countAdminUsers(client);
      if (adminCount <= 1) {
        throw new ConflictError(
          'LAST_ADMIN_PROTECTED',
          'حداقل یک ادمین فعال باید در سیستم باقی بماند.',
        );
      }
    }

    const row = await updateUserAdminFlag(targetUserId, isAdmin, client);
    if (!row) {
      throw new NotFoundError('USER_NOT_FOUND', 'کاربر مورد نظر یافت نشد.');
    }

    await recordAuditLog(
      {
        actorId: actingAdminId,
        action: 'ADMIN_ROLE_UPDATED',
        targetType: 'user_account',
        targetId: targetUserId,
        metadata: { previousIsAdmin: target.is_admin, nextIsAdmin: isAdmin },
        ipAddress: ipAddress ?? null,
      },
      client,
    );

    return row;
  });

  return {
    user: serializeUser(updated),
  };
}

export async function setUserAccountStatus(
  actingAdminId: string,
  targetUserId: string,
  status: UserStatus,
  ipAddress?: string | null,
) {
  if (actingAdminId === targetUserId && status === 'SUSPENDED') {
    throw new ForbiddenError(
      'CANNOT_SUSPEND_SELF',
      'امکان مسدودسازی حساب کاربری خودتان وجود ندارد.',
    );
  }

  const updated = await withTransaction(async (client) => {
    const target = await findUserById(targetUserId, client);
    if (!target) {
      throw new NotFoundError('USER_NOT_FOUND', 'کاربر مورد نظر یافت نشد.');
    }

    const row = await updateUserAccountStatus(targetUserId, status, client);
    if (!row) {
      throw new NotFoundError('USER_NOT_FOUND', 'کاربر مورد نظر یافت نشد.');
    }

    await recordAuditLog(
      {
        actorId: actingAdminId,
        action: 'USER_STATUS_UPDATED',
        targetType: 'user_account',
        targetId: targetUserId,
        metadata: { previousStatus: target.status, nextStatus: status },
        ipAddress: ipAddress ?? null,
      },
      client,
    );

    return row;
  });

  return {
    user: serializeUser(updated),
  };
}

export async function depositToWallet(userId: string, amount: number) {
  return withTransaction(async (client) => {
    const updated = await creditUserWallet(userId, amount, client);
    if (!updated) {
      throw new NotFoundError('USER_NOT_FOUND', 'حساب کاربری یافت نشد.');
    }

    await insertWalletTransaction(
      {
        userId,
        type: 'DEPOSIT',
        amount,
        balanceAfter: updated.wallet_balance,
        description: 'افزایش موجودی کیف پول',
      },
      client,
    );

    return {
      walletBalance: updated.wallet_balance,
    };
  });
}

export async function updateMyProfile(userId: string, fullName: string) {
  const updated = await updateUserProfile(userId, fullName);
  if (!updated) {
    throw new NotFoundError('USER_NOT_FOUND', 'حساب کاربری یافت نشد.');
  }
  return { user: serializeUser(updated) };
}

export async function changeMyPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
) {
  const user = await findUserById(userId);
  if (!user) {
    throw new NotFoundError('USER_NOT_FOUND', 'حساب کاربری یافت نشد.');
  }

  const matches = await bcrypt.compare(currentPassword, user.password_hash);
  if (!matches) {
    throw new UnauthorizedError('INVALID_CURRENT_PASSWORD', 'رمز عبور فعلی اشتباه است.');
  }

  const nextHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await updateUserPasswordHash(userId, nextHash);
  return { updated: true };
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export async function requestEmailVerification(userId: string) {
  const user = await findUserById(userId);
  if (!user) {
    throw new NotFoundError('USER_NOT_FOUND', 'حساب کاربری یافت نشد.');
  }
  if (user.email_verified) {
    return { alreadyVerified: true, message: 'ایمیل شما پیش‌تر تایید شده است.' };
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  await setExValue(`emailverify:${hashToken(rawToken)}`, user.id, 1800);

  await sendTransactionalEmail({
    to: user.email,
    subject: 'تایید نشانی ایمیل در پلتفرم پیرو',
    template: 'EMAIL_VERIFICATION',
    bodyText: `لینک تایید ایمیل شما: ${rawToken}`,
  });

  return {
    alreadyVerified: false,
    message: 'لینک تایید به نشانی ایمیل شما ارسال شد.',
    ...(env.NODE_ENV === 'test' ? { devToken: rawToken } : {}),
  };
}

export async function verifyEmailToken(rawToken: string) {
  const key = `emailverify:${hashToken(rawToken)}`;
  const userId = await getExValue(key);
  if (!userId) {
    throw new BadRequestError('INVALID_OR_EXPIRED_TOKEN', 'توکن تایید ایمیل نامعتبر یا منقضی شده است.');
  }

  const updated = await markUserEmailVerified(userId);
  await delKey(key);
  if (!updated) {
    throw new NotFoundError('USER_NOT_FOUND', 'حساب کاربری یافت نشد.');
  }

  return { user: serializeUser(updated) };
}

export async function forgotPassword(email: string) {
  const user = await findUserByEmail(email);
  let devToken: string | undefined;

  if (user) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    await setExValue(`pwdreset:${hashToken(rawToken)}`, user.id, 1800);
    await sendTransactionalEmail({
      to: user.email,
      subject: 'بازیابی رمز عبور در پلتفرم پیرو',
      template: 'PASSWORD_RESET',
      bodyText: `توکن بازیابی رمز عبور شما: ${rawToken}`,
    });
    if (env.NODE_ENV === 'test') {
      devToken = rawToken;
    }
  }

  return {
    message: 'در صورت وجود حساب کاربری با این ایمیل، دستورالعمل بازیابی رمز عبور ارسال خواهد شد.',
    ...(devToken ? { devToken } : {}),
  };
}

export async function resetPassword(rawToken: string, newPassword: string) {
  const key = `pwdreset:${hashToken(rawToken)}`;
  const userId = await getExValue(key);
  if (!userId) {
    throw new BadRequestError('INVALID_OR_EXPIRED_TOKEN', 'توکن بازیابی رمز عبور نامعتبر یا منقضی شده است.');
  }

  const user = await findUserById(userId);
  if (!user) {
    throw new NotFoundError('USER_NOT_FOUND', 'حساب کاربری یافت نشد.');
  }

  const nextHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await updateUserPasswordHash(userId, nextHash);
  await delKey(key);

  return { reset: true };
}

export async function getPlatformAnalytics() {
  return getAdminPlatformAnalytics();
}

export async function getAdminAuditLogs(limit = 50) {
  const logs = await listAuditLogs(limit);
  return { logs };
}

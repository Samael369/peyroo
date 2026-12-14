import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().trim().email('لطفاً یک نشانی ایمیل معتبر وارد کنید.').max(255),
  password: z.string().min(8, 'رمز عبور باید حداقل ۸ کاراکتر باشد.').max(128),
  fullName: z.string().trim().min(1, 'وارد کردن نام و نام خانوادگی الزامی است.').max(100),
});

export const loginSchema = z.object({
  email: z.string().trim().email('لطفاً یک نشانی ایمیل معتبر وارد کنید.').max(255),
  password: z.string().min(1, 'وارد کردن رمز عبور الزامی است.'),
});

export const activeModeSchema = z.object({
  activeMode: z.enum(['MENTEE', 'MENTOR']),
});

export const adminUserListQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
});

export const adminUserIdParamSchema = z.object({
  id: z.string().uuid('شناسه کاربر نامعتبر است.'),
});

export const updateAdminRoleSchema = z.object({
  isAdmin: z.boolean(),
});

export const walletDepositSchema = z.object({
  amount: z
    .number()
    .int()
    .min(50000, 'حداقل مبلغ شارژ ۵۰٬۰۰۰ تومان است.')
    .max(50000000, 'حداکثر مبلغ شارژ ۵۰٬۰۰۰٬۰۰۰ تومان است.'),
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(1, 'وارد کردن نام و نام خانوادگی الزامی است.').max(100),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'وارد کردن رمز عبور فعلی الزامی است.'),
  newPassword: z.string().min(8, 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.').max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('لطفاً یک نشانی ایمیل معتبر وارد کنید.').max(255),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'توکن بازیابی رمز عبور نامعتبر است.'),
  newPassword: z.string().min(8, 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.').max(128),
});

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(16, 'توکن تایید ایمیل نامعتبر است.'),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
});

export const auditLogsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

import { z } from 'zod';

export const createWithdrawalSchema = z.object({
  amount: z
    .number()
    .int('مبلغ برداشت باید عدد صحیح باشد.')
    .min(50000, 'حداقل مبلغ برداشت ۵۰,۰۰۰ تومان است.')
    .max(100000000, 'مبلغ درخواستی بیش از سقف مجاز است.'),
  iban: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^IR\d{24}$/, 'شماره شبا باید با IR شروع شود و شامل ۲۴ رقم باشد.'),
  accountHolderName: z
    .string()
    .trim()
    .min(2, 'نام صاحب حساب الزامی است.')
    .max(120, 'نام صاحب حساب نباید بیشتر از ۱۲۰ کاراکتر باشد.'),
});

export const withdrawalIdParamSchema = z.object({
  id: z.string().uuid('شناسه درخواست برداشت معتبر نیست.'),
});

export const adminReviewWithdrawalSchema = z.object({
  adminNote: z.string().trim().max(500, 'توضیح ادمین نباید بیشتر از ۵۰۰ کاراکتر باشد.').optional(),
});

export const adminWithdrawalsQuerySchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).optional(),
});

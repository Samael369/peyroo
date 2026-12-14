import React, { useEffect, useState } from 'react';
import { ApiError, apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ModalPortal } from './ModalPortal';

type AuthCardMode = 'login' | 'signup' | 'forgot' | 'reset';

export function AuthFormCard({ onSuccess }: { onSuccess?: () => void }) {
  const { authModalTab, login, register, showToast } = useAuth();
  const [mode, setMode] = useState<AuthCardMode>(authModalTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setMode(authModalTab);
    setError(null);
    setInfoMsg(null);
  }, [authModalTab]);

  const switchMode = (nextMode: AuthCardMode) => {
    setMode(nextMode);
    setError(null);
    setInfoMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        showToast('ورود به حساب کاربری با موفقیت انجام شد.');
        onSuccess?.();
      } else if (mode === 'signup') {
        await register(email, password, fullName);
        showToast('حساب کاربری جدید با موفقیت ساخته شد.');
        onSuccess?.();
      } else if (mode === 'forgot') {
        const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        setInfoMsg(res.message);
      } else {
        await apiFetch('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken.trim(), newPassword }),
        });
        showToast('رمز عبور با موفقیت تغییر یافت. اکنون می‌توانید وارد شوید.');
        setResetToken('');
        setNewPassword('');
        setPassword('');
        setMode('login');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'احراز هویت ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    mode === 'login'
      ? 'ورود به حساب کاربری پیرو'
      : mode === 'signup'
        ? 'ثبت‌نام کاربر جدید در پیرو'
        : mode === 'forgot'
          ? 'بازیابی رمز عبور'
          : 'تعیین رمز عبور جدید';

  return (
    <div className="space-y-5 text-right">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-lg sm:text-xl font-extrabold text-[#2C1A11]">{title}</h3>
          <p className="text-[11px] sm:text-xs text-[#5E4131] mt-0.5">
            به شبکه تخصصی منتورشیپ پیرو خوش آمدید
          </p>
        </div>
      </div>

      {(mode === 'login' || mode === 'signup') && (
        <div className="grid grid-cols-2 gap-1.5 bg-[#EFE3D5] p-1 rounded-[16px] border border-[#DFCFC0]">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={
              mode === 'login'
                ? 'h-9 rounded-[12px] bg-[#2C1A11] text-white font-bold text-xs transition-all shadow-xs cursor-pointer text-center'
                : 'h-9 rounded-[12px] text-[#5E4131] hover:text-[#2C1A11] font-semibold text-xs transition-all cursor-pointer text-center'
            }
          >
            ورود به حساب
          </button>
          <button
            type="button"
            onClick={() => switchMode('signup')}
            className={
              mode === 'signup'
                ? 'h-9 rounded-[12px] bg-[#2C1A11] text-white font-bold text-xs transition-all shadow-xs cursor-pointer text-center'
                : 'h-9 rounded-[12px] text-[#5E4131] hover:text-[#2C1A11] font-semibold text-xs transition-all cursor-pointer text-center'
            }
          >
            ثبت‌نام جدید
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-[14px] p-3 text-xs font-bold bg-rose-50 border border-rose-200 text-rose-800">
          {error}
        </div>
      )}

      {infoMsg && (
        <div className="rounded-[14px] p-3 text-xs font-bold bg-emerald-50 border border-emerald-200 text-emerald-800 space-y-2">
          <p>{infoMsg}</p>
          {mode === 'forgot' && (
            <button
              type="button"
              onClick={() => switchMode('reset')}
              className="text-[11px] underline font-extrabold text-emerald-950 cursor-pointer"
            >
              توکن بازیابی را دریافت کردم، ثبت رمز جدید
            </button>
          )}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
        {mode === 'signup' && (
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#2C1A11]">نام و نام خانوادگی</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="مثال: امیر حسینی"
              className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] placeholder:text-[#5E4131]/60 font-medium shadow-2xs"
            />
          </div>
        )}

        {(mode === 'login' || mode === 'signup' || mode === 'forgot') && (
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[#2C1A11]">ایمیل</label>
            <input
              type="email"
              required
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="mentee@peyroo.ir"
              className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] placeholder:text-[#5E4131]/60 font-medium text-left shadow-2xs"
            />
          </div>
        )}

        {(mode === 'login' || mode === 'signup') && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-[#2C1A11]">رمز عبور (حداقل ۸ کاراکتر)</label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="text-[11px] font-bold text-[#5E4131] hover:text-[#2C1A11] underline cursor-pointer"
                >
                  رمز عبور خود را فراموش کرده‌اید؟
                </button>
              )}
            </div>
            <input
              type="password"
              required
              minLength={8}
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] placeholder:text-[#5E4131]/60 font-medium text-left shadow-2xs"
            />
          </div>
        )}

        {mode === 'reset' && (
          <>
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#2C1A11]">توکن بازیابی رمز عبور</label>
              <input
                type="text"
                required
                dir="ltr"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="توکن ارسال‌شده به ایمیل"
                className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-mono text-left shadow-2xs"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[#2C1A11]">رمز عبور جدید (حداقل ۸ کاراکتر)</label>
              <input
                type="password"
                required
                minLength={8}
                dir="ltr"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-medium text-left shadow-2xs"
              />
            </div>
          </>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full h-11 rounded-[16px] bg-[#2C1A11] hover:bg-[#432A1C] disabled:opacity-60 text-white font-bold text-xs sm:text-sm transition-all shadow-md cursor-pointer"
        >
          {submitting
            ? 'در حال ارسال...'
            : mode === 'login'
              ? 'ورود به حساب کاربری'
              : mode === 'signup'
                ? 'ایجاد حساب کاربری و ورود'
                : mode === 'forgot'
                  ? 'ارسال لینک / توکن بازیابی'
                  : 'ثبت رمز عبور جدید'}
        </button>

        {(mode === 'forgot' || mode === 'reset') && (
          <div className="flex items-center justify-between pt-1 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="text-[#5E4131] hover:text-[#2C1A11] cursor-pointer"
            >
              بازگشت به ورود
            </button>
            {mode === 'forgot' && (
              <button
                type="button"
                onClick={() => switchMode('reset')}
                className="text-[#2C1A11] underline cursor-pointer"
              >
                توکن بازیابی دارم
              </button>
            )}
          </div>
        )}
      </form>
    </div>
  );
}

export function AuthModal() {
  const { authModalOpen, closeAuthModal } = useAuth();

  if (!authModalOpen) return null;

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[70] bg-[#2C1A11]/60 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-backdrop-enter"
        onClick={closeAuthModal}
      >
        <div className="relative w-full max-w-md animate-modal-enter" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={closeAuthModal}
            className="absolute top-4 left-4 z-30 w-9 h-9 rounded-full bg-white/95 hover:bg-[#2C1A11] hover:text-[#F2E8DA] border border-[#DFCFC0] text-[#2C1A11] flex items-center justify-center transition-all cursor-pointer shadow-md"
            title="بستن"
          >
            <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
            </svg>
          </button>

          <div className="liquid-glass-card-frame rounded-[32px] p-6 sm:p-8 shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar">
            <AuthFormCard onSuccess={closeAuthModal} />
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}

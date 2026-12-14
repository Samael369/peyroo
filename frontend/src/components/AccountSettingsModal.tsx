import React, { useEffect, useState } from 'react';
import { ApiError, apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ModalPortal } from './ModalPortal';

export function AccountSettingsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user, refreshUser, showToast } = useAuth();
  const [fullName, setFullName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [verificationRequested, setVerificationRequested] = useState(false);
  const [verifyToken, setVerifyToken] = useState('');
  const [verifyingEmail, setVerifyingEmail] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (open && user) {
      setFullName(user.fullName);
      setVerificationRequested(false);
      setVerifyToken('');
      setCurrentPassword('');
      setNewPassword('');
    }
  }, [open, user]);

  if (!open || !user) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      showToast('وارد کردن نام و نام خانوادگی الزامی است.', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      await apiFetch('/api/users/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName: fullName.trim() }),
      });
      await refreshUser();
      showToast('نام و اطلاعات پروفایل با موفقیت به‌روزرسانی شد.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'به‌روزرسانی پروفایل ناموفق بود.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRequestEmailVerification = async () => {
    setVerifyingEmail(true);
    try {
      const res = await apiFetch<{ alreadyVerified: boolean; message: string }>(
        '/api/users/me/request-email-verification',
        { method: 'POST' },
      );
      showToast(res.message, 'info');
      if (res.alreadyVerified) {
        await refreshUser();
      } else {
        setVerificationRequested(true);
      }
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'ارسال کد تایید ناموفق بود.', 'error');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyToken.trim()) return;
    setVerifyingEmail(true);
    try {
      await apiFetch('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: verifyToken.trim() }),
      });
      await refreshUser();
      setVerificationRequested(false);
      setVerifyToken('');
      showToast('ایمیل شما با موفقیت تایید شد.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'تایید ایمیل ناموفق بود.', 'error');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await apiFetch('/api/users/me/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      showToast('رمز عبور با موفقیت تغییر یافت.');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'تغییر رمز عبور ناموفق بود.', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[70] bg-[#2C1A11]/75 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-enter"
        onClick={onClose}
      >
        <div
          dir="rtl"
          className="liquid-glass-card-frame w-full max-w-lg rounded-[28px] p-6 sm:p-7 space-y-5 text-right shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar animate-modal-enter"
          onClick={(e) => e.stopPropagation()}
        >
        <div className="flex items-center justify-between border-b border-[#DFCFC0]/60 pb-3.5">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#2C1A11]">تنظیمات حساب کاربری</h3>
            <p className="text-[11px] text-[#5E4131]" dir="ltr">
              {user.email}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="w-8 h-8 rounded-full bg-white hover:bg-stone-100 border border-[#DFCFC0] flex items-center justify-center text-[#2C1A11] cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {/* 1. Profile FullName */}
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[20px] p-4 space-y-3"
        >
          <h4 className="text-xs font-extrabold text-[#2C1A11]">مشخصات فردی</h4>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="نام و نام خانوادگی"
              className="flex-1 h-10 px-3 rounded-[12px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11]"
            />
            <button
              type="submit"
              disabled={savingProfile}
              className="h-10 px-4 rounded-[12px] bg-[#2C1A11] hover:bg-[#432A1C] disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
            >
              {savingProfile ? 'در حال ذخیره...' : 'ذخیره نام'}
            </button>
          </div>
        </form>

        {/* 2. Email Verification */}
        <div className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[20px] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-extrabold text-[#2C1A11]">وضعیت تایید ایمیل</h4>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${
                user.emailVerified
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              {user.emailVerified ? 'تاییدشده' : 'در انتظار تایید'}
            </span>
          </div>

          {!user.emailVerified && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={verifyingEmail}
                  onClick={() => void handleRequestEmailVerification()}
                  className="h-9 px-3.5 rounded-[12px] bg-white hover:bg-[#EFE3D5] border border-[#DFCFC0] text-xs font-bold text-[#2C1A11] cursor-pointer disabled:opacity-50"
                >
                  {verifyingEmail ? 'در حال ارسال...' : 'ارسال توکن تایید ایمیل'}
                </button>
                {!verificationRequested && (
                  <button
                    type="button"
                    onClick={() => setVerificationRequested(true)}
                    className="text-[11px] font-bold text-[#5E4131] hover:text-[#2C1A11] underline cursor-pointer"
                  >
                    توکن تایید دارم
                  </button>
                )}
              </div>

              {verificationRequested && (
                <form onSubmit={(e) => void handleVerifyEmail(e)} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={verifyToken}
                    onChange={(e) => setVerifyToken(e.target.value)}
                    placeholder="توکن تایید ایمیل"
                    className="flex-1 h-9 px-3 rounded-[12px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs font-mono text-left text-[#2C1A11]"
                  />
                  <button
                    type="submit"
                    disabled={verifyingEmail}
                    className="h-9 px-4 rounded-[12px] bg-[#2C1A11] hover:bg-[#432A1C] disabled:opacity-50 text-white text-xs font-bold cursor-pointer shrink-0"
                  >
                    تایید ایمیل
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* 3. Change Password */}
        <form
          onSubmit={(e) => void handleChangePassword(e)}
          className="bg-[#FBF8F4] border border-[#DFCFC0] rounded-[20px] p-4 space-y-3"
        >
          <h4 className="text-xs font-extrabold text-[#2C1A11]">تغییر رمز عبور</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="password"
              required
              dir="ltr"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="رمز عبور فعلی"
              className="h-10 px-3 rounded-[12px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-left text-[#2C1A11]"
            />
            <input
              type="password"
              required
              minLength={8}
              dir="ltr"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="رمز جدید (حداقل ۸ کاراکتر)"
              className="h-10 px-3 rounded-[12px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-left text-[#2C1A11]"
            />
          </div>
          <button
            type="submit"
            disabled={savingPassword}
            className="h-10 px-5 rounded-[12px] bg-[#2C1A11] hover:bg-[#432A1C] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
          >
            {savingPassword ? 'در حال تغییر...' : 'به‌روزرسانی رمز عبور'}
          </button>
        </form>
      </div>
    </div>
    </ModalPortal>
  );
}

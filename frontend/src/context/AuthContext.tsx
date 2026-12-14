import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch } from '../api/client';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastItem {
  id: number;
  type: ToastType;
  message: string;
}

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  status: 'ACTIVE' | 'SUSPENDED';
  isMenteeEnabled: boolean;
  isMentorEnabled: boolean;
  isAdmin: boolean;
  walletBalance: number;
  emailVerified?: boolean;
}

export interface MentorProfileSummary {
  id: string;
  userId: string;
  headline: string;
  biography: string;
  expertiseTags: string[];
  baseSessionRate: number;
  currency: string;
  defaultMeetingUrl?: string;
  averageRating: number;
  totalReviewsCount: number;
}

export interface MentorApplicationSummary {
  id: string;
  userId: string;
  trackingCode: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  fullName: string;
  email: string;
  phone: string;
  province: string;
  city: string;
  motivations: string[];
  headline: string;
  experienceYears: string;
  companySelect: string;
  companyDetail: string;
  linkedinUrl: string;
  githubUrl: string;
  blogUrl: string;
  biography: string;
  expertiseTags: string[];
  customTopic: string;
  defaultDurationMinutes: number;
  baseSessionRate: number;
  currency: string;
  defaultMeetingUrl: string;
  weeklySessions: number;
  offerSprint: boolean;
  adminNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AuthContextValue {
  user: UserSummary | null;
  mentorProfile: MentorProfileSummary | null;
  mentorApplication: MentorApplicationSummary | null;
  activeMode: 'MENTEE' | 'MENTOR';
  loading: boolean;
  authModalOpen: boolean;
  authModalTab: 'login' | 'signup';
  logoutModalOpen: boolean;
  toast: ToastItem | null;
  openAuthModal: (tab?: 'login' | 'signup') => void;
  closeAuthModal: () => void;
  openLogoutModal: () => void;
  closeLogoutModal: () => void;
  showToast: (message: string, type?: ToastType) => void;
  dismissToast: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, fullName: string) => Promise<void>;
  logout: () => Promise<void>;
  switchMode: (mode: 'MENTEE' | 'MENTOR') => Promise<void>;
  refreshUser: () => Promise<void>;
}

const TAB_SESSION_KEY = 'peyroo_tab_session';

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [mentorProfile, setMentorProfile] = useState<MentorProfileSummary | null>(null);
  const [mentorApplication, setMentorApplication] = useState<MentorApplicationSummary | null>(null);
  const [activeMode, setActiveMode] = useState<'MENTEE' | 'MENTOR'>('MENTEE');
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'signup'>('login');
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastItem | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearToastTimer = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const dismissToast = useCallback(() => {
    clearToastTimer();
    setToast(null);
  }, [clearToastTimer]);

  const showToast = useCallback(
    (message: string, type: ToastType = 'success') => {
      clearToastTimer();
      setToast({ id: Date.now(), type, message });
      toastTimerRef.current = setTimeout(() => {
        setToast(null);
        toastTimerRef.current = null;
      }, 4500);
    },
    [clearToastTimer]
  );

  useEffect(() => clearToastTimer, [clearToastTimer]);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiFetch<{
        user: UserSummary;
        activeMode: 'MENTEE' | 'MENTOR';
        mentorProfile: MentorProfileSummary | null;
        mentorApplication: MentorApplicationSummary | null;
      }>('/api/users/me');
      setUser(data.user);
      setActiveMode(data.activeMode);
      setMentorProfile(data.mentorProfile);
      setMentorApplication(data.mentorApplication ?? null);
    } catch {
      setUser(null);
      setMentorProfile(null);
      setMentorApplication(null);
      setActiveMode('MENTEE');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let hasTabSession = false;
    try {
      hasTabSession = sessionStorage.getItem(TAB_SESSION_KEY) === '1';
    } catch {
      hasTabSession = false;
    }

    if (!hasTabSession) {
      // Browser/tab opened fresh: ensure any lingering session cookie is cleared
      void fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'X-Requested-With': 'PeyrooApp' },
        credentials: 'include',
      }).catch(() => {});
      setUser(null);
      setMentorProfile(null);
      setMentorApplication(null);
      setActiveMode('MENTEE');
      setLoading(false);
      return;
    }

    void refreshUser();
  }, [refreshUser]);

  const openAuthModal = useCallback((tab: 'login' | 'signup' = 'login') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const openLogoutModal = useCallback(() => {
    setLogoutModalOpen(true);
  }, []);

  const closeLogoutModal = useCallback(() => {
    setLogoutModalOpen(false);
  }, []);

  const login = async (email: string, password: string) => {
    await apiFetch('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    try {
      sessionStorage.setItem(TAB_SESSION_KEY, '1');
    } catch {
      // Ignore storage restrictions
    }
    await refreshUser();
  };

  const register = async (email: string, password: string, fullName: string) => {
    await apiFetch('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, fullName }),
    });
    await login(email, password);
  };

  const logout = async () => {
    try {
      sessionStorage.removeItem(TAB_SESSION_KEY);
    } catch {
      // Ignore storage restrictions
    }
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'X-Requested-With': 'PeyrooApp' },
        credentials: 'include',
      });
    } catch {
      // Clear local session state even if network logout fails
    }
    setUser(null);
    setMentorProfile(null);
    setMentorApplication(null);
    setActiveMode('MENTEE');
  };

  const switchMode = async (mode: 'MENTEE' | 'MENTOR') => {
    const data = await apiFetch<{ activeMode: 'MENTEE' | 'MENTOR' }>('/api/users/me/active-mode', {
      method: 'PATCH',
      body: JSON.stringify({ activeMode: mode }),
    });
    setActiveMode(data.activeMode);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        mentorProfile,
        mentorApplication,
        activeMode,
        loading,
        authModalOpen,
        authModalTab,
        logoutModalOpen,
        toast,
        openAuthModal,
        closeAuthModal,
        openLogoutModal,
        closeLogoutModal,
        showToast,
        dismissToast,
        login,
        register,
        logout,
        switchMode,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

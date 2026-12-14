import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, apiFetch, formatToman, sanitizeAmountInput, toPersianDigits } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  COMPANY_GROUPS,
  COMPANY_QUICK_CHIPS,
  DURATION_OPTIONS,
  FEE_PRESETS,
  IRAN_PROVINCES_CITIES,
  MENTOR_MOTIVATIONS,
} from '../data/iranLocations';
import {
  FIELDS_TAXONOMY,
  FIELD_BY_ID,
  SKILL_BY_ID,
  findSkillByTagOrName,
  matchesSearchTerm,
  normalizeSearchText,
} from '../data/taxonomy';

type PortalView = 'wizard' | 'calculator' | 'criteria' | 'tracker';

const MAX_EXPERTISE_SKILLS = 8;

const STEP_LABELS = [
  'گام ۱ از ۵: هویت، انگیزه و رویکرد مربی‌گری',
  'گام ۲ از ۵: سوابق ارشدیت و شرکت‌ها',
  'گام ۳ از ۵: تخصص‌های فنی و استک',
  'گام ۴ از ۵: تعرفه، پکیج‌ها و محاسبه‌گر درآمد',
  'گام ۵ از ۵: وضعیت بررسی و فعال‌سازی پروفایل',
] as const;

const STEP_PILLS = [
  { step: 1, title: '۱. انگیزه و سبک' },
  { step: 2, title: '۲. سوابق ارشدیت' },
  { step: 3, title: '۳. تخصص‌های فنی' },
  { step: 4, title: '۴. تعرفه و محاسبه‌گر' },
  { step: 5, title: '۵. وضعیت پرونده' },
] as const;

export function BecomeMentorPage() {
  const { user, mentorProfile, mentorApplication, refreshUser, openAuthModal, showToast } = useAuth();

  const [portalView, setPortalView] = useState<PortalView>('wizard');
  const [currentStep, setCurrentStep] = useState(1);

  // Step 1
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [province, setProvince] = useState('تهران');
  const [city, setCity] = useState(IRAN_PROVINCES_CITIES['تهران'][0]);
  const [motivations, setMotivations] = useState<string[]>(['giveback', 'leadership']);

  // Step 2 (headline & biography map directly to backend)
  const [headline, setHeadline] = useState('');
  const [experience, setExperience] = useState('5-8');
  const [companySelect, setCompanySelect] = useState('bazaar');
  const [companyDetail, setCompanyDetail] = useState('');
  const [linkedin, setLinkedin] = useState('');
  const [github, setGithub] = useState('');
  const [blog, setBlog] = useState('');
  const [biography, setBiography] = useState('');

  // Step 3 (selectedSkills + customProposals map directly to expertiseTags)
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [customProposals, setCustomProposals] = useState<string[]>([]);
  const [skillQuery, setSkillQuery] = useState('');
  const [autocompleteOpen, setAutocompleteOpen] = useState(false);
  const [activeOptionIdx, setActiveOptionIdx] = useState(-1);
  const [explorerOpen, setExplorerOpen] = useState(false);
  const [activeFieldId, setActiveFieldId] = useState(FIELDS_TAXONOMY[0].id);
  const [step3Error, setStep3Error] = useState(false);
  const [customTopic, setCustomTopic] = useState('');

  // Step 4 (baseSessionRateText & defaultMeetingUrl map directly to backend)
  const [defaultDuration, setDefaultDuration] = useState(45);
  const [baseSessionRateText, setBaseSessionRateText] = useState('400000');
  const [defaultMeetingUrl, setDefaultMeetingUrl] = useState('');
  const [saving, setSaving] = useState(false);

  // Standalone Revenue Calculator (View 2)
  const [calcDuration, setCalcDuration] = useState(45);
  const [calcFee, setCalcFee] = useState(400000);
  const [calcSessions, setCalcSessions] = useState(4);

  // Tracker (View 4 & Step 5)
  const [trackingQuery, setTrackingQuery] = useState('');

  const comboboxRef = useRef<HTMLDivElement>(null);
  const skillInputRef = useRef<HTMLInputElement>(null);
  const wizardFormRef = useRef<HTMLFormElement>(null);

  const applyTagsToState = (tags: string[]) => {
    const matchedIds: string[] = [];
    const customList: string[] = [];
    for (const tag of tags) {
      const skill = findSkillByTagOrName(tag);
      if (skill) {
        if (!matchedIds.includes(skill.id)) matchedIds.push(skill.id);
      } else if (tag.trim() && !customList.includes(tag.trim())) {
        customList.push(tag.trim());
      }
    }
    setSelectedSkills(matchedIds);
    setCustomProposals(customList);
  };

  // Sync user identity, backend application, and approved mentor profile
  useEffect(() => {
    if (!user) return;
    setFullName((prev) => prev || user.fullName);
    setEmail((prev) => prev || user.email);
  }, [user]);

  useEffect(() => {
    if (!mentorApplication) return;
    setFullName(mentorApplication.fullName);
    setEmail(mentorApplication.email);
    setPhone(mentorApplication.phone);
    if (mentorApplication.province && IRAN_PROVINCES_CITIES[mentorApplication.province]) {
      setProvince(mentorApplication.province);
      const validCities = IRAN_PROVINCES_CITIES[mentorApplication.province];
      setCity(
        mentorApplication.city && validCities.includes(mentorApplication.city)
          ? mentorApplication.city
          : validCities[0],
      );
    }
    if (mentorApplication.motivations.length > 0) {
      setMotivations(mentorApplication.motivations);
    }
    setHeadline(mentorApplication.headline);
    if (mentorApplication.experienceYears) setExperience(mentorApplication.experienceYears);
    if (mentorApplication.companySelect) setCompanySelect(mentorApplication.companySelect);
    setCompanyDetail(mentorApplication.companyDetail);
    setLinkedin(mentorApplication.linkedinUrl);
    setGithub(mentorApplication.githubUrl);
    setBlog(mentorApplication.blogUrl);
    setBiography(mentorApplication.biography);
    applyTagsToState(mentorApplication.expertiseTags);
    setCustomTopic(mentorApplication.customTopic);
    setDefaultDuration(mentorApplication.defaultDurationMinutes);
    setBaseSessionRateText(String(mentorApplication.baseSessionRate));
    setDefaultMeetingUrl(mentorApplication.defaultMeetingUrl);
    setTrackingQuery(mentorApplication.trackingCode);
  }, [mentorApplication]);

  useEffect(() => {
    if (!mentorProfile) return;
    setHeadline(mentorProfile.headline);
    setBiography(mentorProfile.biography);
    setBaseSessionRateText(String(mentorProfile.baseSessionRate));
    if (mentorProfile.defaultMeetingUrl) {
      setDefaultMeetingUrl(mentorProfile.defaultMeetingUrl);
    }
    applyTagsToState(mentorProfile.expertiseTags);
  }, [mentorProfile]);

  // Outside click & Escape for Step 3 combobox
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (comboboxRef.current && !comboboxRef.current.contains(e.target as Node)) {
        setAutocompleteOpen(false);
        setActiveOptionIdx(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const availableCities = IRAN_PROVINCES_CITIES[province] ?? ['تهران (مرکز استان)'];
  const totalExpertiseCount = selectedSkills.length + customProposals.length;

  const autocompleteOptions = useMemo(() => {
    const q = skillQuery.trim();
    const allSkills = Object.values(SKILL_BY_ID);
    const matchedSkills = q
      ? allSkills
          .filter(
            (s) =>
              matchesSearchTerm(s.fa, q) ||
              matchesSearchTerm(s.en, q) ||
              matchesSearchTerm(s.fieldFa, q) ||
              s.aliases.some((a) => matchesSearchTerm(a, q)),
          )
          .slice(0, 7)
      : allSkills.slice(0, 6);

    const nq = normalizeSearchText(q);
    const hasExact =
      Boolean(nq) &&
      allSkills.some((s) => normalizeSearchText(s.fa) === nq || normalizeSearchText(s.en) === nq);

    const opts: Array<{ type: 'skill'; skill: (typeof allSkills)[number] } | { type: 'custom'; label: string }> =
      matchedSkills.map((skill) => ({ type: 'skill', skill }));
    if (q && !hasExact) {
      opts.push({ type: 'custom', label: q });
    }
    return opts;
  }, [skillQuery]);

  const handleProvinceChange = (nextProvince: string) => {
    setProvince(nextProvince);
    const nextCities = IRAN_PROVINCES_CITIES[nextProvince] ?? [];
    setCity(nextCities[0] ?? '');
  };

  const toggleMotivation = (id: string) => {
    setMotivations((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleCompanySelect = (val: string) => {
    setCompanySelect(val);
    if (val === 'other' && companyDetail === 'پیش از این در اسنپ') {
      setCompanyDetail('');
    }
  };

  const toggleSkill = (skillId: string) => {
    const exists = selectedSkills.includes(skillId);
    if (!exists && selectedSkills.length + customProposals.length >= MAX_EXPERTISE_SKILLS) {
      showToast('حداکثر می‌توانید ۸ حوزه یا مهارت تخصصی انتخاب کنید.', 'info');
      return;
    }
    const next = exists ? selectedSkills.filter((id) => id !== skillId) : [...selectedSkills, skillId];
    setSelectedSkills(next);
    if (next.length + customProposals.length >= 3) setStep3Error(false);
  };

  const addCustomProposal = (rawLabel: string) => {
    const label = rawLabel.replace(/[<>]/g, '').trim();
    if (!label) return;
    if (selectedSkills.length + customProposals.length >= MAX_EXPERTISE_SKILLS) {
      showToast('حداکثر می‌توانید ۸ حوزه یا مهارت تخصصی انتخاب کنید.', 'info');
      return;
    }
    const nLabel = normalizeSearchText(label);
    const exactSkill = Object.values(SKILL_BY_ID).find(
      (s) => normalizeSearchText(s.fa) === nLabel || normalizeSearchText(s.en) === nLabel,
    );
    if (exactSkill) {
      if (!selectedSkills.includes(exactSkill.id)) {
        setSelectedSkills((prev) => [...prev, exactSkill.id]);
      }
    } else if (!customProposals.some((p) => normalizeSearchText(p) === nLabel)) {
      setCustomProposals((prev) => [...prev, label]);
    }
    setStep3Error(false);
  };

  const removeCustomProposal = (idx: number) => {
    setCustomProposals((prev) => prev.filter((_, i) => i !== idx));
  };

  const selectAutocompleteOption = (idx: number) => {
    const opt = autocompleteOptions[idx];
    if (!opt) return;
    if (opt.type === 'skill') {
      toggleSkill(opt.skill.id);
    } else {
      addCustomProposal(opt.label);
    }
    setSkillQuery('');
    setActiveOptionIdx(-1);
    skillInputRef.current?.focus();
  };

  const handleSkillKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !skillQuery) {
      if (customProposals.length > 0) {
        setCustomProposals((prev) => prev.slice(0, -1));
        return;
      }
      if (selectedSkills.length > 0) {
        setSelectedSkills((prev) => prev.slice(0, -1));
        return;
      }
    }

    if (!autocompleteOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setAutocompleteOpen(true);
      return;
    }
    if (!autocompleteOpen) return;

    if (e.key === 'ArrowDown' && autocompleteOptions.length > 0) {
      e.preventDefault();
      setActiveOptionIdx((prev) => (prev + 1) % autocompleteOptions.length);
    } else if (e.key === 'ArrowUp' && autocompleteOptions.length > 0) {
      e.preventDefault();
      setActiveOptionIdx((prev) => (prev - 1 + autocompleteOptions.length) % autocompleteOptions.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeOptionIdx >= 0 && autocompleteOptions[activeOptionIdx]) {
        selectAutocompleteOption(activeOptionIdx);
      } else if (autocompleteOptions.length > 0) {
        selectAutocompleteOption(0);
      }
    } else if (e.key === 'Escape') {
      setAutocompleteOpen(false);
      setActiveOptionIdx(-1);
    }
  };

  const goToStep = (step: number) => {
    if (step < 1 || step > 5) return;
    if (currentStep === 3 && step > 3 && totalExpertiseCount < 3) {
      setStep3Error(true);
      skillInputRef.current?.focus();
      return;
    }
    setCurrentStep(step);
    wizardFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  // Wizard Step 4 payout numbers
  const parsedFee = baseSessionRateText.trim() ? Number(baseSessionRateText) : NaN;
  const validFee = Number.isFinite(parsedFee) && parsedFee >= 0 ? parsedFee : 0;
  const mentorShare = validFee - Math.round(validFee * 0.05);

  // Standalone calculator payout numbers
  const calcPerSessionMentor = calcFee - Math.round(calcFee * 0.05);
  const calcMonthly = calcPerSessionMentor * calcSessions * 4;
  const calcAnnual = calcMonthly * 12;

  const handleWizardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal('login');
      showToast('برای ثبت و فعال‌سازی پروفایل منتور ابتدا وارد حساب کاربری شوید.', 'info');
      return;
    }

    if (!headline.trim()) {
      setCurrentStep(2);
      showToast('لطفاً عنوان شغلی فعلی خود را وارد کنید.', 'error');
      return;
    }

    if (biography.trim().length < 20) {
      setCurrentStep(2);
      showToast('بیوگرافی حرفه‌ای باید حداقل ۲۰ کاراکتر باشد.', 'error');
      return;
    }

    if (totalExpertiseCount < 3) {
      setStep3Error(true);
      setCurrentStep(3);
      showToast('لطفاً حداقل ۳ حوزه یا مهارت تخصصی انتخاب کنید.', 'error');
      return;
    }

    if (!baseSessionRateText.trim() || !Number.isFinite(parsedFee) || parsedFee < 0) {
      setCurrentStep(4);
      showToast('لطفاً تعرفه جلسه را وارد کنید.', 'error');
      return;
    }

    const resolvedMeetingUrl = defaultMeetingUrl.trim()
      ? defaultMeetingUrl.trim()
      : `https://meet.jit.si/peyroo-${user.id.replace(/-/g, '').slice(0, 10)}`;

    if (defaultMeetingUrl.trim() && !/^https:\/\/.+$/i.test(resolvedMeetingUrl)) {
      setCurrentStep(4);
      showToast('لینک پیش‌فرض اتاق جلسه باید با https:// شروع شود.', 'error');
      return;
    }

    const expertiseTags = Array.from(
      new Set([
        ...selectedSkills.map((id) => SKILL_BY_ID[id]?.fa).filter((v): v is string => Boolean(v)),
        ...customProposals,
      ]),
    );

    setSaving(true);
    try {
      if (user.isMentorEnabled) {
        await apiFetch('/api/users/me/mentor-profile', {
          method: 'PUT',
          body: JSON.stringify({
            headline: headline.trim(),
            biography: biography.trim(),
            expertiseTags,
            baseSessionRate: Math.round(validFee),
            currency: 'IRR',
            defaultMeetingUrl: resolvedMeetingUrl,
          }),
        });
        await refreshUser();
        showToast('تغییرات پروفایل منتور با موفقیت ذخیره شد.', 'success');
      } else {
        const res = await apiFetch<{ application: { trackingCode: string } }>('/api/mentor-applications', {
          method: 'POST',
          body: JSON.stringify({
            fullName: fullName.trim() || user.fullName,
            email: email.trim() || user.email,
            phone: phone.trim(),
            province,
            city,
            motivations,
            headline: headline.trim(),
            experienceYears: experience,
            companySelect,
            companyDetail: companyDetail.trim(),
            linkedinUrl: linkedin.trim(),
            githubUrl: github.trim(),
            blogUrl: blog.trim(),
            biography: biography.trim(),
            expertiseTags,
            customTopic: customTopic.trim(),
            defaultDurationMinutes: defaultDuration,
            baseSessionRate: Math.round(validFee),
            currency: 'IRR',
            defaultMeetingUrl: resolvedMeetingUrl,
            weeklySessions: 3,
            offerSprint: false,
          }),
        });
        setTrackingQuery(res.application.trackingCode);
        await refreshUser();
        showToast('درخواست مربی‌گری شما ثبت شد و برای بررسی و تماس ادمین ارسال گردید.', 'success');
      }
      setCurrentStep(5);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'ثبت اطلاعات ناموفق بود.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTrackQuery = () => {
    const trimmed = trackingQuery.trim();
    if (!trimmed) {
      showToast('لطفاً کد پیگیری پرونده را وارد کنید.', 'error');
      return;
    }
    if (user?.isMentorEnabled || mentorApplication?.status === 'APPROVED') {
      showToast(`پرونده ${trimmed} تایید شده و پروفایل مربیگری شما فعال است.`, 'success');
    } else if (mentorApplication?.status === 'PENDING') {
      showToast(`پرونده ${mentorApplication.trackingCode} در صف بررسی و تماس ادمین قرار دارد.`, 'info');
    } else if (mentorApplication?.status === 'REJECTED') {
      showToast(`پرونده ${mentorApplication.trackingCode} نیاز به اصلاح دارد. یادداشت ادمین را بررسی کنید.`, 'error');
    } else {
      showToast(`پرونده‌ای با کد ${trimmed} هنوز ثبت نهایی نشده است.`, 'info');
    }
  };

  const activeField = FIELD_BY_ID[activeFieldId] ?? FIELDS_TAXONOMY[0];
  const stepPercentages = ['۲۰٪', '۴۰٪', '۶۰٪', '۸۰٪', '۱۰۰٪'];
  const progressPercentWidth = `${currentStep * 20}%`;

  return (
    <main className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-10 space-y-8">
      {/* Hero Header + 4-Tab Portal Switcher */}
      <section className="liquid-glass-card-frame rounded-[32px] p-6 sm:p-8 md:p-10 text-center space-y-5 relative overflow-hidden">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#8EC5FF]/25 border border-[#8EC5FF]/60 text-xs font-bold text-[#2C1A11]">
          <svg className="w-3.5 h-3.5 text-[#2C1A11]" viewBox="0 0 24 24" fill="currentColor">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
          </svg>
          <span>سامانه مستقل مربیان و معماران ارشد پیرو</span>
        </div>

        <h1 className="text-2xl sm:text-3xl md:text-[38px] font-black text-[#2C1A11] leading-[1.35] tracking-tight max-w-3xl mx-auto">
          پنل اختصاصی پذیرش، ارزیابی و راهبری مربیان پیرو
        </h1>

        <p className="text-xs sm:text-sm md:text-[15px] text-[#5E4131] leading-[1.9] max-w-2xl mx-auto">
          در این پنل می‌توانید به عنوان مهندس یا معمار ارشد ثبت‌نام کنید، سهم ۹۰ درصدی درآمد خود را محاسبه نمایید، از معیارهای ارزیابی شورای فنی مطلع شوید و وضعیت پرونده خود را پیگیری کنید.
        </p>

        <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 max-w-4xl mx-auto w-full">
          <button
            type="button"
            onClick={() => setPortalView('wizard')}
            className={`h-11 px-3 sm:px-4 rounded-2xl text-xs sm:text-[12.5px] font-bold transition-all cursor-pointer flex items-center justify-center gap-2 w-full text-center ${
              portalView === 'wizard'
                ? 'bg-[#2C1A11] text-white shadow-md'
                : 'bg-white/75 hover:bg-white text-[#5E4131] hover:text-[#2C1A11] border border-[#DFCFC0] hover:border-[#2C1A11]'
            }`}
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <polyline points="16 11 18 13 22 9" />
            </svg>
            <span className="truncate">۱. فرم ثبت‌نام و ارزیابی (۵ مرحله)</span>
          </button>

          <button
            type="button"
            onClick={() => setPortalView('calculator')}
            className={`h-11 px-3 sm:px-4 rounded-2xl text-xs sm:text-[12.5px] font-bold transition-all cursor-pointer flex items-center justify-center gap-2 w-full text-center ${
              portalView === 'calculator'
                ? 'bg-[#2C1A11] text-white shadow-md'
                : 'bg-white/75 hover:bg-white text-[#5E4131] hover:text-[#2C1A11] border border-[#DFCFC0] hover:border-[#2C1A11]'
            }`}
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect width="18" height="18" x="3" y="3" rx="2" />
              <line x1="8" y1="12" x2="16" y2="12" />
              <line x1="12" y1="8" x2="12" y2="16" />
            </svg>
            <span className="truncate">۲. محاسبه‌گر زنده درآمد</span>
          </button>

          <button
            type="button"
            onClick={() => setPortalView('criteria')}
            className={`h-11 px-3 sm:px-4 rounded-2xl text-xs sm:text-[12.5px] font-bold transition-all cursor-pointer flex items-center justify-center gap-2 w-full text-center ${
              portalView === 'criteria'
                ? 'bg-[#2C1A11] text-white shadow-md'
                : 'bg-white/75 hover:bg-white text-[#5E4131] hover:text-[#2C1A11] border border-[#DFCFC0] hover:border-[#2C1A11]'
            }`}
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
            <span className="truncate">۳. معیارهای ارزیابی کیفی هیئت علمی</span>
          </button>

          <button
            type="button"
            onClick={() => setPortalView('tracker')}
            className={`h-11 px-3 sm:px-4 rounded-2xl text-xs sm:text-[12.5px] font-bold transition-all cursor-pointer flex items-center justify-center gap-2 w-full text-center ${
              portalView === 'tracker'
                ? 'bg-[#2C1A11] text-white shadow-md'
                : 'bg-white/75 hover:bg-white text-[#5E4131] hover:text-[#2C1A11] border border-[#DFCFC0] hover:border-[#2C1A11]'
            }`}
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <span className="truncate">۴. تابلوی رهگیری آنلاین پرونده</span>
          </button>
        </div>
      </section>

      {/* VIEW 1: 5-STEP APPLICATION WIZARD */}
      {portalView === 'wizard' && (
        <section className="space-y-6">
          <div className="liquid-glass-card-frame rounded-[32px] p-6 sm:p-9 shadow-xl space-y-8">
            {!user && (
              <div className="rounded-[18px] p-4 bg-amber-50 border border-amber-200 text-amber-950 text-xs font-bold flex flex-wrap items-center justify-between gap-3">
                <span>برای ثبت نهایی و فعال‌سازی پروفایل منتور، ابتدا باید وارد حساب کاربری خود شوید.</span>
                <button
                  type="button"
                  onClick={() => openAuthModal('login')}
                  className="h-9 px-4 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  ورود / ثبت‌نام
                </button>
              </div>
            )}

            {/* Step Progress Bar */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-[#5E4131]">
                <span>{STEP_LABELS[currentStep - 1]}</span>
                <span className="text-emerald-800">{stepPercentages[currentStep - 1]} تکمیل شده</span>
              </div>

              <div className="w-full h-2.5 rounded-full bg-[#EFE3D5] overflow-hidden">
                <div
                  className="h-full bg-[#2C1A11] rounded-full transition-all duration-300"
                  style={{ width: progressPercentWidth }}
                />
              </div>

              <div className="flex sm:grid sm:grid-cols-5 gap-2 pt-1 text-center text-[10.5px] sm:text-xs font-bold overflow-x-auto pb-1">
                {STEP_PILLS.map((pill) => {
                  const isActive = pill.step === currentStep;
                  const isCompleted = pill.step < currentStep || (pill.step === 5 && Boolean(user?.isMentorEnabled));
                  return (
                    <button
                      key={pill.step}
                      type="button"
                      onClick={() => goToStep(pill.step)}
                      className={`py-2 px-3 sm:px-1 rounded-xl border transition-all cursor-pointer shrink-0 whitespace-nowrap sm:whitespace-normal font-bold ${
                        isActive
                          ? 'bg-[#2C1A11] text-white border-[#2C1A11]'
                          : isCompleted
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-white/80 text-[#5E4131] border-[#DFCFC0] hover:border-[#2C1A11]/50'
                      }`}
                    >
                      {pill.title}
                    </button>
                  );
                })}
              </div>
            </div>

            <form ref={wizardFormRef} onSubmit={(e) => void handleWizardSubmit(e)} className="space-y-6">
              {/* STEP 1 */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  <div className="border-b border-[#DFCFC0]/60 pb-3">
                    <h2 className="text-xl font-black text-[#2C1A11]">اطلاعات تماس، انگیزه و سبک مربی‌گری</h2>
                    <p className="text-xs text-[#5E4131] mt-1">
                      مشخصات اولیه خود و دلیل اصلی علاقه به پیوستن به مربیان پیرو را مشخص کنید.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#2C1A11]">
                        نام و نام خانوادگی <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="نام و نام خانوادگی شما"
                        className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-medium"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#2C1A11]">
                        ایمیل کاری / رسمی <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        dir="ltr"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@company.ir"
                        className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-medium text-left"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#2C1A11]">
                        شماره موبایل (جهت هماهنگی پیامکی نشست‌ها)
                      </label>
                      <input
                        type="tel"
                        dir="ltr"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="09123456789"
                        className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-medium text-left"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-[#2C1A11]">استان محل سکونت</label>
                        <select
                          value={province}
                          onChange={(e) => handleProvinceChange(e.target.value)}
                          className="w-full h-11 px-3 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-semibold cursor-pointer"
                        >
                          {Object.keys(IRAN_PROVINCES_CITIES).map((prov) => (
                            <option key={prov} value={prov}>
                              {prov === 'سایر' ? 'سایر / مقیم خارج' : prov}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-[#2C1A11]">شهر محل سکونت</label>
                        <select
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full h-11 px-3 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-semibold cursor-pointer"
                        >
                          {availableCities.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    <label className="block text-xs font-bold text-[#2C1A11]">
                      انگیزه‌های شما از مربی‌گری در پیرو:
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {MENTOR_MOTIVATIONS.map((item) => {
                        const checked = motivations.includes(item.id);
                        return (
                          <label
                            key={item.id}
                            className={`flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer transition-all ${
                              checked
                                ? 'border-[#2C1A11] bg-[#FBF8F4]'
                                : 'border-[#DFCFC0] bg-white hover:border-[#2C1A11]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleMotivation(item.id)}
                              className="mt-1 w-4 h-4 rounded accent-[#2C1A11]"
                            />
                            <div>
                              <span className="text-xs font-bold text-[#2C1A11] block">{item.title}</span>
                              <span className="text-[11px] text-[#5E4131]">{item.description}</span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex justify-end pt-4">
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="h-11 px-7 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs inline-flex items-center gap-2 transition-all shadow-xs cursor-pointer"
                    >
                      <span>مرحله بعد: سوابق ارشدیت و شرکت‌ها</span>
                      <svg className="w-4 h-4 rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M5 12h14M12 5l7 7-7 7" />
                      </svg>
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2 */}
              {currentStep === 2 && (
                <div className="space-y-6">
                  <div className="border-b border-[#DFCFC0]/60 pb-3">
                    <h2 className="text-xl font-black text-[#2C1A11]">سوابق ارشدیت، سازمان‌ها و لینک‌های تایید اعتبار</h2>
                    <p className="text-xs text-[#5E4131] mt-1">
                      پیرو تنها مربیان دارای حداقل ۳ تا ۵ سال سابقه کار ارشد را پس از ارزیابی هیئت علمی می‌پذیرد.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#2C1A11]">
                        عنوان شغلی فعلی شما <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={headline}
                        onChange={(e) => setHeadline(e.target.value)}
                        placeholder="مثال: مهندس ارشد بک‌اند / معمار سیستم‌های توزیع‌شده"
                        className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-medium"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#2C1A11]">
                        سابقه کار حرفه‌ای مرتبط در مهندسی نرم‌افزار
                      </label>
                      <select
                        value={experience}
                        onChange={(e) => setExperience(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-medium cursor-pointer"
                      >
                        <option value="3-5">۳ الی ۵ سال سابقه کار ارشد (Senior Engineer)</option>
                        <option value="5-8">۵ الی ۸ سال سابقه تخصصی (Staff / Tech Lead)</option>
                        <option value="8+">بیش از ۸ سال سابقه حرفه‌ای (Principal Architect / Director)</option>
                      </select>
                    </div>

                    {/* Company / Brand card */}
                    <div className="sm:col-span-2 bg-[#FBF8F4] p-4 sm:p-5 rounded-[22px] border border-[#DFCFC0] space-y-3">
                      <div className="border-b border-[#DFCFC0]/60 pb-2.5">
                        <label className="block text-xs font-bold text-[#2C1A11]">
                          شرکت یا پلتفرم محل فعالیت فعلی / تجارب کلیدی
                        </label>
                        <p className="text-[11px] text-[#5E4131] mt-0.5">
                          انتخاب آسان از بین برندهای شاخص فناوری، یا درج دستی نام کسب‌وکار شخصی و سایر سازمان‌ها
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-bold text-[#2C1A11]">
                            انتخاب پلتفرم یا برند سازمانی:
                          </label>
                          <select
                            value={companySelect}
                            onChange={(e) => handleCompanySelect(e.target.value)}
                            className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-semibold cursor-pointer"
                          >
                            {COMPANY_GROUPS.map((group) => (
                              <optgroup key={group.label} label={group.label}>
                                {group.options.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </optgroup>
                            ))}
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-[11px] font-bold text-[#2C1A11]">
                            {companySelect === 'other' ? (
                              <span className="text-amber-950">نام شرکت، برند یا کسب‌وکار شما:</span>
                            ) : (
                              'تیم، محصول یا سوابق کلیدی تکمیلی:'
                            )}
                          </label>
                          <input
                            type="text"
                            value={companyDetail}
                            onChange={(e) => setCompanyDetail(e.target.value)}
                            placeholder={
                              companySelect === 'other'
                                ? 'نام سازمان، استارتاپ یا برند تجاری خود را بنویسید...'
                                : 'مثال: تیم زیرساخت و پلتفرم داده'
                            }
                            className={`w-full h-11 px-3.5 rounded-[16px] border focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-medium ${
                              companySelect === 'other'
                                ? 'border-amber-400 bg-amber-50/40'
                                : 'border-[#DFCFC0] bg-white'
                            }`}
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10.5px] text-[#5E4131] ml-1 font-medium">دسترسی سریع:</span>
                        {COMPANY_QUICK_CHIPS.map((chip) => {
                          const isSelected = companySelect === chip.value;
                          const isOther = chip.value === 'other';
                          return (
                            <button
                              key={chip.value}
                              type="button"
                              onClick={() => handleCompanySelect(chip.value)}
                              className={`h-7 px-2.5 rounded-lg border text-[10.5px] cursor-pointer transition-all ${
                                isSelected
                                  ? 'bg-[#2C1A11] text-white border-[#2C1A11] font-bold'
                                  : isOther
                                    ? 'bg-amber-100 hover:bg-amber-200 border-amber-300 text-amber-950 font-bold'
                                    : 'bg-white hover:bg-[#F2E8DA] border-[#DFCFC0] text-[#2C1A11] font-semibold'
                              }`}
                            >
                              {chip.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#2C1A11]">لینک پروفایل لینکدین (LinkedIn URL)</label>
                      <input
                        type="url"
                        dir="ltr"
                        value={linkedin}
                        onChange={(e) => setLinkedin(e.target.value)}
                        placeholder="https://linkedin.com/in/username"
                        className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-medium text-left"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#2C1A11]">لینک گیت‌هاب (GitHub Profile)</label>
                      <input
                        type="url"
                        dir="ltr"
                        value={github}
                        onChange={(e) => setGithub(e.target.value)}
                        placeholder="https://github.com/username"
                        className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-medium text-left"
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <label className="block text-xs font-bold text-[#2C1A11]">
                        وبلاگ فنی / مقالات معماری یا کانال پادکست (اختیاری)
                      </label>
                      <input
                        type="url"
                        dir="ltr"
                        value={blog}
                        onChange={(e) => setBlog(e.target.value)}
                        placeholder="https://yourblog.ir/architecture"
                        className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-medium text-left"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-bold text-[#2C1A11]">
                        معرفی حرفه‌ای برای نمایش در پروفایل عمومی مربیان (حداقل ۲۰ کاراکتر):{' '}
                        <span className="text-red-500">*</span>
                      </label>
                      <span
                        className={`text-[11px] font-bold ${
                          biography.trim().length >= 20 ? 'text-emerald-700' : 'text-[#5E4131]'
                        }`}
                      >
                        {toPersianDigits(biography.trim().length)} کاراکتر
                      </span>
                    </div>
                    <textarea
                      required
                      minLength={20}
                      rows={4}
                      value={biography}
                      onChange={(e) => setBiography(e.target.value)}
                      placeholder="سوابق مهندسی، حوزه‌های تخصصی، چالش‌های مقیاس‌پذیری و تجربیات راهنمایی شما..."
                      className="w-full p-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-medium leading-[1.8]"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-4">
                    <button
                      type="button"
                      onClick={() => goToStep(1)}
                      className="h-11 px-5 rounded-full bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-[#2C1A11] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>← مرحله قبل</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      className="h-11 px-7 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs inline-flex items-center gap-2 shadow-xs cursor-pointer"
                    >
                      <span>مرحله بعد: تخصص‌های فنی و استک</span>
                      <svg className="w-4 h-4 rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M5 12h14M12 5l7 7-7 7" />
                      </svg>
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3 */}
              {currentStep === 3 && (
                <div className="space-y-6">
                  <div className="border-b border-[#DFCFC0]/60 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div>
                      <h2 className="text-xl font-black text-[#2C1A11]">حوزه‌های تخصصی و مهارت‌های فنی</h2>
                      <p className="text-xs text-[#5E4131] mt-1">
                        حوزه یا تخصص‌های دقیق خود را جستجو و انتخاب کنید. در صورت نبود یک فناوری جدید، می‌توانید آن را پیشنهاد دهید.
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-bold shrink-0 self-start sm:self-auto ${
                        totalExpertiseCount >= 3
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-[#F5E9CF] border-amber-300 text-[#79551F]'
                      }`}
                    >
                      {totalExpertiseCount >= 3
                        ? `${toPersianDigits(totalExpertiseCount)} از ${toPersianDigits(MAX_EXPERTISE_SKILLS)} تخصص انتخاب‌شده`
                        : `${toPersianDigits(totalExpertiseCount)} از ${toPersianDigits(MAX_EXPERTISE_SKILLS)} تخصص (حداقل ۳ مورد)`}
                    </span>
                  </div>

                  {/* Combobox + Explorer Toggle */}
                  <div className="space-y-3 relative z-20">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <div ref={comboboxRef} className="relative flex-1 min-w-0">
                        <div
                          onClick={() => skillInputRef.current?.focus()}
                          className="w-full min-h-[50px] px-3 py-1.5 rounded-[16px] bg-white border border-[#DFCFC0] focus-within:border-[#2C1A11] focus-within:ring-2 focus-within:ring-[#8EC5FF]/40 flex flex-wrap items-center gap-1.5 transition-all cursor-text"
                        >
                          <svg width="20" height="20" className="w-5 h-5 text-[#5E4131] shrink-0 ml-1" viewBox="0 0 20 20" fill="none">
                            <path
                              d="M14.1667 8.75C14.1667 11.7415 11.7415 14.1667 8.75 14.1667C5.75846 14.1667 3.33333 11.7415 3.33333 8.75C3.33333 5.75846 5.75846 3.33333 8.75 3.33333C11.7415 3.33333 14.1667 5.75846 14.1667 8.75Z"
                              stroke="#5E4131"
                              strokeWidth="1.4"
                            />
                            <path d="M12.9167 12.9167L16.6667 16.6667" stroke="#5E4131" strokeWidth="1.4" strokeLinecap="round" />
                          </svg>

                          {selectedSkills.map((id) => {
                            const skill = SKILL_BY_ID[id];
                            if (!skill) return null;
                            return (
                              <span
                                key={id}
                                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#F3F8FF] border border-[#8EC5FF] text-[#2C1A11] text-[11px] font-bold shrink-0"
                              >
                                <span>{skill.fa}</span>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleSkill(id);
                                  }}
                                  className="w-4 h-4 rounded-full hover:bg-[#8EC5FF]/35 inline-flex items-center justify-center cursor-pointer"
                                  aria-label={`حذف ${skill.fa}`}
                                >
                                  <svg className="w-3 h-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                                  </svg>
                                </button>
                              </span>
                            );
                          })}

                          {customProposals.map((label, idx) => (
                            <span
                              key={`${label}-${idx}`}
                              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#F5E9CF] border border-amber-300 text-[#79551F] text-[11px] font-bold shrink-0"
                            >
                              <span>{label}</span>
                              <span className="text-[9.5px] bg-white/80 px-1.5 py-0.5 rounded-full">پیشنهادی</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeCustomProposal(idx);
                                }}
                                className="w-4 h-4 rounded-full hover:bg-amber-200/70 inline-flex items-center justify-center cursor-pointer"
                                aria-label={`حذف ${label}`}
                              >
                                <svg className="w-3 h-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
                                  <path d="M4 4l8 8M12 4l-8 8" strokeLinecap="round" />
                                </svg>
                              </button>
                            </span>
                          ))}

                          <input
                            ref={skillInputRef}
                            type="text"
                            role="combobox"
                            aria-autocomplete="list"
                            aria-expanded={autocompleteOpen}
                            value={skillQuery}
                            onChange={(e) => {
                              setSkillQuery(e.target.value);
                              setActiveOptionIdx(-1);
                              setAutocompleteOpen(true);
                            }}
                            onFocus={() => setAutocompleteOpen(true)}
                            onKeyDown={handleSkillKeyDown}
                            placeholder="جستجو یا افزودن تخصص (مثلاً: React، PostgreSQL، Kubernetes، امنیت، Rust)..."
                            className="flex-1 min-w-[160px] h-9 bg-transparent border-none outline-none text-xs text-[#2C1A11] placeholder:text-[#5E4131]/70"
                          />
                        </div>

                        {autocompleteOpen && autocompleteOptions.length > 0 && (
                          <div
                            role="listbox"
                            aria-label="پیشنهاد تخصص‌های فنی"
                            className="absolute top-full mt-2 inset-x-0 z-40 bg-white border border-[#DFCFC0] rounded-[20px] shadow-2xl overflow-hidden text-right"
                          >
                            <div className="max-h-[280px] overflow-y-auto divide-y divide-[#DFCFC0]/50">
                              <div className="px-3.5 py-1.5 text-[10.5px] font-bold text-[#5E4131] bg-[#FBF8F4]">
                                {skillQuery.trim()
                                  ? 'تخصص‌های منطبق در درخت پیرو'
                                  : 'تخصص‌های پرکاربرد برای مربی‌گری'}
                              </div>
                              {autocompleteOptions.map((opt, idx) => {
                                const isActive = idx === activeOptionIdx;
                                if (opt.type === 'skill') {
                                  const isSelected = selectedSkills.includes(opt.skill.id);
                                  return (
                                    <button
                                      key={opt.skill.id}
                                      type="button"
                                      role="option"
                                      aria-selected={isActive}
                                      onClick={() => selectAutocompleteOption(idx)}
                                      className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-right cursor-pointer transition-colors ${
                                        isActive ? 'bg-[#F3F8FF]' : 'hover:bg-[#FBF8F4]'
                                      }`}
                                    >
                                      <div className="min-w-0">
                                        <div className="text-xs font-bold text-[#2C1A11] truncate">{opt.skill.fa}</div>
                                        <div className="text-[10.5px] text-[#5E4131] truncate">
                                          {opt.skill.fieldFa}
                                          {opt.skill.en !== opt.skill.fa ? ` • ${opt.skill.en}` : ''}
                                        </div>
                                      </div>
                                      <span
                                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                          isSelected ? 'bg-emerald-100 text-emerald-800' : 'bg-[#F2E8DA] text-[#2C1A11]'
                                        }`}
                                      >
                                        {isSelected ? 'انتخاب‌شده' : '+ افزودن'}
                                      </span>
                                    </button>
                                  );
                                }
                                return (
                                  <button
                                    key={`custom-${opt.label}`}
                                    type="button"
                                    role="option"
                                    aria-selected={isActive}
                                    onClick={() => selectAutocompleteOption(idx)}
                                    className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-right cursor-pointer transition-colors ${
                                      isActive ? 'bg-[#F3F8FF]' : 'bg-[#FFF9EE] hover:bg-[#F5E9CF]/70'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div className="text-xs font-bold text-[#2C1A11] truncate">
                                        + پیشنهاد افزودن تخصص جدید «{opt.label}»
                                      </div>
                                      <div className="text-[10.5px] text-[#79551F]">
                                        به عنوان تخصص جدید به برچسب‌های نمایه شما افزوده می‌شود
                                      </div>
                                    </div>
                                    <span className="px-2.5 py-0.5 rounded-full bg-[#F5E9CF] border border-amber-300 text-[#79551F] text-[10px] font-bold shrink-0">
                                      پیشنهاد جدید
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setExplorerOpen((prev) => !prev)}
                        aria-expanded={explorerOpen}
                        className="h-[50px] px-4 rounded-[16px] bg-[#FBF8F4] hover:bg-[#F2E8DA] border border-[#DFCFC0] hover:border-[#2C1A11]/50 text-xs font-bold text-[#2C1A11] inline-flex items-center justify-between sm:justify-center gap-2 transition-all cursor-pointer shrink-0"
                      >
                        <span className="inline-flex items-center gap-2">
                          <svg
                            className="w-4 h-4 text-[#5E4131]"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <rect width="7" height="7" x="3" y="3" rx="1.5" />
                            <rect width="7" height="7" x="14" y="3" rx="1.5" />
                            <rect width="7" height="7" x="14" y="14" rx="1.5" />
                            <rect width="7" height="7" x="3" y="14" rx="1.5" />
                          </svg>
                          <span>مرور همه ۸ حوزه و تخصص‌ها</span>
                        </span>
                        <svg
                          className={`w-4 h-4 text-[#5E4131] transition-transform duration-200 ${explorerOpen ? 'rotate-180' : ''}`}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="m6 9 6 6 6-6" />
                        </svg>
                      </button>
                    </div>

                    {/* Two-Column Taxonomy Explorer */}
                    {explorerOpen && (
                      <div className="relative z-20 bg-[#FBF8F4] border border-[#DFCFC0] rounded-[20px] p-3.5 sm:p-4 grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-5 space-y-1.5 border-b md:border-b-0 md:border-l border-[#DFCFC0]/80 pb-3 md:pb-0 md:pl-4">
                          <div className="text-[11px] font-bold text-[#5E4131] px-2 pb-1">۱. انتخاب حوزه تخصصی</div>
                          {FIELDS_TAXONOMY.map((field) => {
                            const active = field.id === activeFieldId;
                            const count = field.skills.filter((s) => selectedSkills.includes(s.id)).length;
                            return (
                              <button
                                key={field.id}
                                type="button"
                                onClick={() => setActiveFieldId(field.id)}
                                className={`w-full px-3 py-2 rounded-[14px] text-right flex items-center justify-between gap-2 transition-all cursor-pointer ${
                                  active
                                    ? 'bg-white border border-[#2C1A11] text-[#2C1A11] font-bold shadow-2xs'
                                    : 'bg-transparent hover:bg-white/80 border border-transparent text-[#5E4131] font-medium'
                                }`}
                              >
                                <span className="text-xs truncate">{field.fa}</span>
                                <span
                                  className={`text-[10.5px] px-2 py-0.5 rounded-full font-bold shrink-0 ${
                                    count > 0 ? 'bg-[#8EC5FF]/35 text-[#2C1A11]' : 'bg-[#EFE3D5]/80 text-[#5E4131]'
                                  }`}
                                >
                                  {toPersianDigits(count)}/{toPersianDigits(field.skills.length)}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="md:col-span-7 space-y-3">
                          <div className="pb-2 border-b border-[#DFCFC0]/70">
                            <div className="text-xs sm:text-sm font-extrabold text-[#2C1A11]">{activeField.fa}</div>
                            <div className="text-[10.5px] text-[#5E4131]">
                              {activeField.en} • مهارت‌های مورد نظر خود را انتخاب کنید
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {activeField.skills.map((skill) => {
                              const selected = selectedSkills.includes(skill.id);
                              const limitReached = !selected && totalExpertiseCount >= MAX_EXPERTISE_SKILLS;
                              return (
                                <button
                                  key={skill.id}
                                  type="button"
                                  disabled={limitReached}
                                  onClick={() => toggleSkill(skill.id)}
                                  className={`h-9 px-3 rounded-[12px] text-xs transition-all cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed ${
                                    selected
                                      ? 'bg-[#F3F8FF] border-2 border-[#8EC5FF] text-[#2C1A11] font-bold'
                                      : 'bg-white border border-[#DFCFC0] hover:border-[#2C1A11] text-[#2C1A11] font-medium'
                                  }`}
                                >
                                  {selected && (
                                    <svg className="w-3.5 h-3.5 text-[#2C1A11]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                      <polyline points="20 6 9 17 4 12" />
                                    </svg>
                                  )}
                                  <span>{skill.fa}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}

                    {step3Error && (
                      <div className="bg-rose-50 border border-rose-200 rounded-[14px] p-3 text-xs font-bold text-rose-800 flex items-center gap-2">
                        <svg
                          className="w-4 h-4 text-rose-600 shrink-0"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <circle cx="12" cy="12" r="10" />
                          <line x1="12" y1="8" x2="12" y2="12" />
                          <line x1="12" y1="16" x2="12.01" y2="16" />
                        </svg>
                        <span>برای تایید صلاحیت فنی، لطفاً حداقل ۳ حوزه یا مهارت تخصصی انتخاب یا پیشنهاد کنید.</span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 pt-2">
                    <label className="block text-xs font-bold text-[#2C1A11]">
                      موضوع یا عنوان تخصصی پیشنهادی شما برای جلسات:
                    </label>
                    <input
                      type="text"
                      value={customTopic}
                      onChange={(e) => setCustomTopic(e.target.value)}
                      placeholder="مثال: طراحی سیستم‌های پرداخت پرتراکنش با قابلیت Zero Data-Loss"
                      className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] font-medium"
                    />
                  </div>

                  <div className="flex items-center justify-between pt-4">
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="h-11 px-5 rounded-full bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-[#2C1A11] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>← مرحله قبل</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => goToStep(4)}
                      className="h-11 px-7 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs inline-flex items-center gap-2 shadow-xs cursor-pointer"
                    >
                      <span>مرحله بعد: تعرفه، پکیج‌ها و محاسبه‌گر درآمد</span>
                      <svg className="w-4 h-4 rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M5 12h14M12 5l7 7-7 7" />
                      </svg>
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 4 */}
              {currentStep === 4 && (
                <div className="space-y-6">
                  <div className="border-b border-[#DFCFC0]/60 pb-3">
                    <h2 className="text-xl font-black text-[#2C1A11]">تعرفه، مدت جلسه و پیش‌نمایش درآمد مربی</h2>
                    <p className="text-xs text-[#5E4131] mt-1">
                      مدت زمان پیش‌فرض و تعرفه هر نشست را تعیین کنید. این مبلغ از منتی دریافت شده و درآمد خالص شما پس از تکمیل جلسه به کیف پول واریز می‌شود.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                    <div className="col-span-1 md:col-span-6 space-y-4">
                      <div className="space-y-1.5">
                        <label htmlFor="mentor-default-duration" className="block text-xs font-bold text-[#2C1A11]">
                          مدت زمان پیش‌فرض هر نشست: <span className="text-red-500">*</span>
                        </label>
                        <select
                          id="mentor-default-duration"
                          value={defaultDuration}
                          onChange={(e) => setDefaultDuration(Number(e.target.value))}
                          className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs font-semibold text-[#2C1A11] cursor-pointer"
                        >
                          {DURATION_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-2">
                        <label htmlFor="mentor-fee-input" className="block text-xs font-bold text-[#2C1A11]">
                          تعرفه پیشنهادی برای هر نشست {toPersianDigits(defaultDuration)} دقیقه‌ای:{' '}
                          <span className="text-red-500">*</span>
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="numeric"
                            id="mentor-fee-input"
                            required
                            dir="ltr"
                            placeholder="مثلاً ۵۰۰۰۰۰"
                            value={baseSessionRateText}
                            onChange={(e) => setBaseSessionRateText(sanitizeAmountInput(e.target.value))}
                            className="w-full h-12 px-4 pl-16 rounded-[16px] bg-white border-2 border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-base font-black text-[#2C1A11] font-mono text-left"
                          />
                          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-[#5E4131]">
                            تومان
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[10px] text-[#5E4131] ml-1">پیشنهادهای متداول:</span>
                          {FEE_PRESETS.map((preset) => {
                            const active = baseSessionRateText !== '' && validFee === preset;
                            return (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setBaseSessionRateText(String(preset))}
                                className={`h-7 px-2.5 rounded-lg border text-[10px] font-bold cursor-pointer transition-all ${
                                  active
                                    ? 'bg-[#2C1A11] text-white border-[#2C1A11]'
                                    : 'bg-white hover:bg-[#F2E8DA] border-[#DFCFC0] text-[#2C1A11]'
                                }`}
                              >
                                {formatToman(preset).replace(' تومان', '')}
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-[11px] text-[#5E4131]">
                          پیشنهاد پیرو برای سطح ارشد / معمار نرم‌افزار: بین ۳۰۰٬۰۰۰ تا ۵۰۰٬۰۰۰ تومان
                        </p>
                      </div>

                      <div className="space-y-1.5">
                        <label htmlFor="mentor-meeting-url" className="block text-xs font-bold text-[#2C1A11]">
                          لینک پیش‌فرض میت / اتاق جلسه (اختیاری — https://):
                        </label>
                        <input
                          id="mentor-meeting-url"
                          type="url"
                          dir="ltr"
                          value={defaultMeetingUrl}
                          onChange={(e) => setDefaultMeetingUrl(e.target.value)}
                          placeholder="مثلاً https://meet.google.com/abc-defg-hij"
                          className="w-full h-11 px-3.5 rounded-[16px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs text-[#2C1A11] text-left font-mono"
                        />
                      </div>
                    </div>

                    {/* Right payout card */}
                    <div className="col-span-1 md:col-span-6 bg-[#FBF8F4] border-2 border-[#DFCFC0] rounded-[24px] p-5 space-y-4 shadow-sm">
                      <div className="flex items-center justify-between border-b border-[#DFCFC0]/70 pb-3">
                        <h4 className="text-xs font-black text-[#2C1A11]">پیش‌نمایش درآمد مربی (در ازای هر جلسه):</h4>
                        <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                          تسویه امانی امن
                        </span>
                      </div>

                      <div className="space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-[#5E4131]">تعرفه جلسه (پرداختی منتی):</span>
                          <span className="font-bold text-[#2C1A11]">{formatToman(validFee)}</span>
                        </div>

                        <div className="flex items-center justify-between text-emerald-800 font-bold bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
                          <span>درآمد خالص واریزی به کیف پول شما:</span>
                          <span className="text-sm font-black">{formatToman(mentorShare)}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-4">
                    <button
                      type="button"
                      onClick={() => goToStep(3)}
                      className="h-11 px-5 rounded-full bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-[#2C1A11] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>← مرحله قبل</span>
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="h-11 px-8 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs inline-flex items-center gap-2 transition-all shadow-md cursor-pointer"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M20 6L9 17l-5-5" />
                      </svg>
                      <span>
                        {saving
                          ? 'در حال ارسال...'
                          : user?.isMentorEnabled
                            ? 'ذخیره تغییرات و به‌روزرسانی پروفایل منتور'
                            : mentorApplication
                              ? 'ویرایش و ارسال مجدد برای بررسی ادمین'
                              : 'ارسال درخواست برای بررسی ادمین'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 5 */}
              {currentStep === 5 && (
                <div className="space-y-6">
                  <div className="border-b border-[#DFCFC0]/60 pb-3 flex items-center justify-between flex-wrap gap-3">
                    <div>
                      <h2 className="text-xl font-black text-[#2C1A11]">وضعیت بررسی و فعال‌سازی پروفایل منتور</h2>
                      <p className="text-xs text-[#5E4131] mt-1">
                        {user?.isMentorEnabled
                          ? 'پروفایل منتور شما توسط ادمین تایید و در سامانه پیرو فعال شده است.'
                          : mentorApplication?.status === 'PENDING'
                            ? 'اطلاعات شما برای پنل ادمین ارسال شده است و پس از بررسی سوابق و تماس هماهنگی تایید خواهد شد.'
                            : mentorApplication?.status === 'REJECTED'
                              ? 'درخواست شما توسط ادمین بررسی شده و نیاز به بازنگری و ارسال مجدد دارد.'
                              : 'پس از تکمیل مراحل قبل و ارسال فرم، پرونده شما برای بررسی و تماس ادمین ثبت می‌شود.'}
                      </p>
                    </div>
                    {mentorApplication?.trackingCode && (
                      <div className="text-right">
                        <span className="text-[11px] text-[#5E4131] block">کد پیگیری پرونده:</span>
                        <span className="font-mono text-sm font-black text-[#2C1A11] bg-white px-2.5 py-1 rounded-lg border border-[#DFCFC0]">
                          {mentorApplication.trackingCode}
                        </span>
                      </div>
                    )}
                  </div>

                  {user?.isMentorEnabled || mentorApplication?.status === 'APPROVED' ? (
                    <div className="bg-emerald-50 border-2 border-emerald-300 rounded-[24px] p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 text-right">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-200 text-emerald-900 flex items-center justify-center shrink-0">
                          <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        </div>
                        <div>
                          <h3 className="text-sm sm:text-base font-black text-emerald-950">
                            پروفایل منتور شما تایید و فعال است
                          </h3>
                          <p className="text-xs text-emerald-800 mt-0.5 font-semibold">
                            اکنون می‌توانید از طریق میز کار منتور، بازه‌های زمانی آزاد خود را برای رزرو منتی‌ها منتشر کنید.
                          </p>
                          {mentorApplication?.adminNotes && (
                            <p className="text-[11px] text-emerald-900 mt-1">
                              یادداشت ادمین: {mentorApplication.adminNotes}
                            </p>
                          )}
                        </div>
                      </div>
                      <Link
                        to="/dashboard"
                        className="h-10 px-5 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs inline-flex items-center gap-2 shrink-0"
                      >
                        <span>ورود به میز کار منتور</span>
                      </Link>
                    </div>
                  ) : mentorApplication?.status === 'PENDING' ? (
                    <div className="bg-amber-50 border border-amber-300 rounded-[24px] p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 text-right">
                        <div className="w-12 h-12 rounded-2xl bg-amber-200 text-amber-900 flex items-center justify-center shrink-0">
                          <svg className="w-6 h-6 animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                        </div>
                        <div>
                          <h3 className="text-sm sm:text-base font-black text-[#2C1A11]">
                            در انتظار بررسی و تماس ادمین برای تایید نهایی
                          </h3>
                          <p className="text-xs text-[#5E4131] mt-0.5">
                            درخواست شما با موفقیت به پنل ادمین ارسال شد. ادمین پس از بررسی سوابق (و در صورت نیاز تماس با شما) حساب منتور را فعال می‌کند.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => goToStep(1)}
                        className="h-10 px-5 rounded-full bg-white hover:bg-amber-100 border border-amber-400 text-amber-950 font-bold text-xs cursor-pointer shrink-0"
                      >
                        ویرایش اطلاعات ارسالی
                      </button>
                    </div>
                  ) : mentorApplication?.status === 'REJECTED' ? (
                    <div className="bg-rose-50 border border-rose-300 rounded-[24px] p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 text-right">
                        <div className="w-12 h-12 rounded-2xl bg-rose-200 text-rose-900 flex items-center justify-center shrink-0">
                          <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                            <circle cx="12" cy="12" r="10" />
                            <path d="M15 9l-6 6M9 9l6 6" strokeLinecap="round" />
                          </svg>
                        </div>
                        <div>
                          <h3 className="text-sm sm:text-base font-black text-rose-950">
                            درخواست نیازمند اصلاح و ارسال مجدد است
                          </h3>
                          <p className="text-xs text-rose-800 mt-0.5">
                            {mentorApplication.adminNotes
                              ? `یادداشت ادمین: ${mentorApplication.adminNotes}`
                              : 'لطفاً اطلاعات و لینک‌های تخصصی خود را بررسی و مجدداً ارسال کنید.'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => goToStep(1)}
                        className="h-10 px-5 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs cursor-pointer shrink-0"
                      >
                        اصلاح و ارسال مجدد
                      </button>
                    </div>
                  ) : (
                    <div className="bg-amber-50 border border-amber-300 rounded-[24px] p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="flex items-center gap-3.5 text-right">
                        <div className="w-12 h-12 rounded-2xl bg-amber-200 text-amber-900 flex items-center justify-center shrink-0">
                          <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="10" />
                            <polyline points="12 6 12 12 16 14" />
                          </svg>
                        </div>
                        <div>
                          <h3 className="text-sm sm:text-base font-black text-[#2C1A11]">
                            فرم هنوز برای ادمین ارسال نشده است
                          </h3>
                          <p className="text-xs text-[#5E4131] mt-0.5">
                            برای ارسال درخواست مربیگری، به گام ۴ بازگردید و دکمه ارسال به ادمین را بزنید.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => goToStep(4)}
                        className="h-10 px-5 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs cursor-pointer shrink-0"
                      >
                        بازگشت به گام ۴ و ارسال درخواست
                      </button>
                    </div>
                  )}

                  {/* 4-Stage Pipeline */}
                  <div className="bg-white rounded-[24px] p-6 border border-[#DFCFC0] space-y-5">
                    <h4 className="text-xs font-black text-[#2C1A11]">مراحل بررسی و فعال‌سازی مربیان در پیرو:</h4>
                    <div className="space-y-4">
                      <div className="flex items-start gap-4">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 font-bold text-xs ${
                            mentorApplication || user?.isMentorEnabled
                              ? 'bg-emerald-500 text-white'
                              : headline.trim() && biography.trim().length >= 20
                                ? 'bg-amber-400 text-amber-950'
                                : 'bg-[#EFE3D5] text-[#5E4131]'
                          }`}
                        >
                          ۱
                        </div>
                        <div>
                          <span className="text-xs font-bold text-[#2C1A11]">ارسال اطلاعات، سوابق و تخصص‌ها به پنل ادمین</span>
                          <p className="text-[11px] text-[#5E4131]">
                            {mentorApplication || user?.isMentorEnabled
                              ? 'اطلاعات و تعرفه شما ثبت و به صف بررسی ادمین ارسال شده است.'
                              : 'در انتظار تکمیل و ارسال نهایی فرم در گام ۴'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-4">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 font-bold text-xs ${
                            user?.isMentorEnabled || mentorApplication?.status === 'APPROVED'
                              ? 'bg-emerald-500 text-white'
                              : mentorApplication?.status === 'PENDING'
                                ? 'bg-amber-400 text-amber-950 animate-pulse'
                                : mentorApplication?.status === 'REJECTED'
                                  ? 'bg-rose-500 text-white'
                                  : 'bg-[#EFE3D5] text-[#5E4131]'
                          }`}
                        >
                          ۲
                        </div>
                        <div>
                          <span className="text-xs font-bold text-[#2C1A11]">بررسی سوابق و تماس ادمین برای تایید نهایی</span>
                          <p className="text-[11px] text-[#5E4131]">
                            {user?.isMentorEnabled || mentorApplication?.status === 'APPROVED'
                              ? 'سوابق توسط ادمین بررسی و تایید شد.'
                              : mentorApplication?.status === 'PENDING'
                                ? 'در حال بررسی توسط ادمین؛ در صورت نیاز ادمین با شماره یا ایمیل شما تماس می‌گیرد.'
                                : mentorApplication?.status === 'REJECTED'
                                  ? 'درخواست نیاز به اصلاح دارد.'
                                  : 'پس از ارسال درخواست آغاز می‌شود.'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-4">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 font-bold text-xs ${
                            user?.isMentorEnabled ? 'bg-emerald-500 text-white' : 'bg-[#EFE3D5] text-[#5E4131]'
                          }`}
                        >
                          ۳
                        </div>
                        <div>
                          <span className="text-xs font-bold text-[#2C1A11]">فعال‌سازی حساب منتور و نمایش در لیست پیرو</span>
                          <p className="text-[11px] text-[#5E4131]">
                            {user?.isMentorEnabled
                              ? 'دسترسی منتور برای حساب شما فعال شده است.'
                              : 'بلافاصله پس از تایید نهایی ادمین فعال می‌گردد.'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-start gap-4">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 font-bold text-xs ${
                            user?.isMentorEnabled ? 'bg-emerald-500 text-white' : 'bg-[#EFE3D5] text-[#5E4131]'
                          }`}
                        >
                          ۴
                        </div>
                        <div>
                          <span className="text-xs font-bold text-[#2C1A11]">انتشار زمان‌های آزاد در میز کار و آغاز رزرو</span>
                          <p className="text-[11px] text-[#5E4131]">
                            نمایش پروفایل شما در فهرست منتورهای پیرو و امکان رزرو مستقیم توسط منتی‌ها
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                    <Link
                      to="/"
                      className="w-full sm:w-auto h-11 px-6 rounded-full bg-white hover:bg-[#F2E8DA] border border-[#DFCFC0] text-[#2C1A11] font-bold text-xs inline-flex items-center justify-center gap-2"
                    >
                      <span>← بازگشت به صفحه کاوش منتورها</span>
                    </Link>

                    {user?.isMentorEnabled && (
                      <Link
                        to="/dashboard"
                        className="w-full sm:w-auto h-11 px-7 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs inline-flex items-center justify-center gap-2 shadow-md"
                      >
                        <span>ورود به میز کار مربی</span>
                        <svg className="w-4 h-4 rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <path d="M5 12h14M12 5l7 7-7 7" />
                        </svg>
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </form>
          </div>
        </section>
      )}

      {/* VIEW 2: STANDALONE REVENUE CALCULATOR */}
      {portalView === 'calculator' && (
        <section className="space-y-6">
          <div className="liquid-glass-card-frame rounded-[32px] p-6 sm:p-9 space-y-6">
            <div className="border-b border-[#DFCFC0]/60 pb-3">
              <h2 className="text-xl sm:text-2xl font-black text-[#2C1A11]">
                محاسبه‌گر مستقل درآمد مربیان
              </h2>
              <p className="text-xs text-[#5E4131] mt-1">
                با تنظیم تعرفه جلسه و ساعات آزاد هفتگی، تخمین درآمد ماهانه و سالانه خود را مشاهده کنید.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="col-span-1 md:col-span-6 space-y-5">
                <div className="space-y-1.5">
                  <label htmlFor="calc-duration-select" className="block text-xs font-bold text-[#2C1A11]">
                    مدت زمان هر نشست مشاوره:
                  </label>
                  <select
                    id="calc-duration-select"
                    value={calcDuration}
                    onChange={(e) => setCalcDuration(Number(e.target.value))}
                    className="w-full h-11 px-3.5 rounded-[14px] bg-white border border-[#DFCFC0] focus:border-[#2C1A11] outline-none text-xs font-semibold text-[#2C1A11] cursor-pointer"
                  >
                    {DURATION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#2C1A11]">
                    تعرفه پیشنهادی برای هر نشست {toPersianDigits(calcDuration)} دقیقه‌ای:
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={200000}
                      max={1200000}
                      step={50000}
                      value={calcFee}
                      onChange={(e) => setCalcFee(Number(e.target.value))}
                      className="flex-1 accent-[#2C1A11] cursor-pointer"
                    />
                    <span className="w-32 h-10 rounded-xl bg-white border border-[#DFCFC0] flex items-center justify-center font-black text-sm text-[#2C1A11]">
                      {formatToman(calcFee).replace(' تومان', ' ت')}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#2C1A11]">تعداد نشست‌های مشاوره در هفته:</label>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={1}
                      max={12}
                      step={1}
                      value={calcSessions}
                      onChange={(e) => setCalcSessions(Number(e.target.value))}
                      className="flex-1 accent-[#2C1A11] cursor-pointer"
                    />
                    <span className="w-32 h-10 rounded-xl bg-white border border-[#DFCFC0] flex items-center justify-center font-bold text-xs text-[#2C1A11]">
                      {toPersianDigits(calcSessions)} جلسه در هفته
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-[#79551F] space-y-1">
                  <span className="font-bold block">تسویه امن و بدون تاخیر:</span>
                  <p className="leading-relaxed">
                    تمامی نشست‌ها به صورت امانی مدیریت شده و درآمد خالص شما بلافاصله پس از تکمیل جلسه به کیف پول مشترک حسابتان واریز می‌شود.
                  </p>
                </div>
              </div>

              <div className="col-span-1 md:col-span-6 bg-[#FBF8F4] border-2 border-[#DFCFC0] rounded-[28px] p-6 space-y-4">
                <h3 className="text-xs font-black text-[#2C1A11] border-b border-[#DFCFC0]/60 pb-3">
                  برآورد درآمدهای شما در پیرو:
                </h3>

                <div className="space-y-3 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-[#5E4131]">درآمد خالص شما از هر جلسه:</span>
                    <span className="font-black text-sm text-emerald-800">{formatToman(calcPerSessionMentor)}</span>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-[#DFCFC0]">
                    <span className="font-bold text-[#2C1A11]">تخمین درآمد ماهانه (۴ هفته):</span>
                    <span className="text-xl font-black text-[#2C1A11]">{formatToman(calcMonthly)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-[#5E4131]">تخمین درآمد سالانه:</span>
                    <span className="text-sm font-black text-emerald-900">{formatToman(calcAnnual)}</span>
                  </div>
                </div>

                <div className="pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      setBaseSessionRateText(String(calcFee));
                      setDefaultDuration(calcDuration);
                      setPortalView('wizard');
                    }}
                    className="w-full h-11 rounded-2xl bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                  >
                    <span>تکمیل فرم ثبت‌نام با این تعرفه</span>
                    <svg className="w-3.5 h-3.5 rotate-180" viewBox="0 0 20 20" fill="currentColor">
                      <path
                        fillRule="evenodd"
                        d="M12.293 5.293a1 1 0 011.414 0l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-2.293-2.293a1 1 0 010-1.414z"
                        clipRule="evenodd"
                      />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* VIEW 3: VETTING CRITERIA & STANDARDS */}
      {portalView === 'criteria' && (
        <section className="space-y-6">
          <div className="liquid-glass-card-frame rounded-[32px] p-6 sm:p-9 space-y-6">
            <div className="border-b border-[#DFCFC0]/60 pb-3">
              <h2 className="text-xl sm:text-2xl font-black text-[#2C1A11]">
                معیارهای اعتبارسنجی و شرایط ورود به هیئت علمی مربیان
              </h2>
              <p className="text-xs text-[#5E4131] mt-1">
                جهت حفظ بالاترین سطح کیفی، مربیان پیرو بر اساس ۴ شاخص اساسی ارزیابی می‌شوند.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-[#DFCFC0] space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-900 flex items-center justify-center font-bold text-xs">
                    ۱
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-[#2C1A11]">سابقه کار ارشد و رهبری فنی</h3>
                </div>
                <p className="text-xs text-[#5E4131] leading-relaxed">
                  داشتن حداقل ۳ الی ۵ سال سابقه کار تخصصی در سطح Senior، Lead یا Architect در شرکت‌های مقیاس‌بالا، استارتاپ‌های پیشرو یا پروژه‌های متن‌باز با ستاره‌های معتبر.
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#DFCFC0] space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-900 flex items-center justify-center font-bold text-xs">
                    ۲
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-[#2C1A11]">ساختار کدهای گیت‌هاب و مستندسازی</h3>
                </div>
                <p className="text-xs text-[#5E4131] leading-relaxed">
                  بررسی پول ریکوئست‌ها، سابقه کامیت‌ها و رعایت Clean Code و الگوهای طراحی استاندارد توسط هیئت بازبینی فنی پیرو.
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#DFCFC0] space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-900 flex items-center justify-center font-bold text-xs">
                    ۳
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-[#2C1A11]">تعهد به زمان‌بندی و دستورکارهای مدون</h3>
                </div>
                <p className="text-xs text-[#5E4131] leading-relaxed">
                  الزام به مطالعه چالش‌های ثبت‌شده منتی پیش از جلسه و خودداری از لغو نشست‌ها در فاصله کمتر از ۲۴ ساعت جهت احترام به وقت طرفین.
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#DFCFC0] space-y-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-900 flex items-center justify-center font-bold text-xs">
                    ۴
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-[#2C1A11]">محرمانگی کدهای منتی و قرارداد NDA</h3>
                </div>
                <p className="text-xs text-[#5E4131] leading-relaxed">
                  تمامی مربیان موظف به رعایت محرمانگی اطلاعات هستند تا منتی‌ها با خیال آسوده سورس‌کد و معماری خود را به اشتراک بگذارند.
                </p>
              </div>
            </div>

            <div className="pt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setPortalView('wizard')}
                className="h-11 px-8 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <span>شروع فرآیند ثبت‌نام و پذیرش ←</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* VIEW 4: APPLICATION TRACKER */}
      {portalView === 'tracker' && (
        <section className="space-y-6">
          <div className="liquid-glass-card-frame rounded-[32px] p-6 sm:p-9 space-y-6">
            <div className="border-b border-[#DFCFC0]/60 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-xl sm:text-2xl font-black text-[#2C1A11]">
                  تابلوی زنده رهگیری وضعیت درخواست مربیگری
                </h2>
                <p className="text-xs text-[#5E4131] mt-1">
                  با وارد کردن کد پیگیری، آخرین وضعیت پروفایل مربیگری خود را بررسی کنید.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={trackingQuery}
                  onChange={(e) => setTrackingQuery(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-white border border-[#DFCFC0] font-mono text-xs font-bold text-[#2C1A11] text-center"
                />
                <button
                  type="button"
                  onClick={handleTrackQuery}
                  className="h-10 px-4 rounded-xl bg-[#2C1A11] hover:bg-[#432A1C] text-white text-xs font-bold cursor-pointer"
                >
                  استعلام
                </button>
              </div>
            </div>

            {user?.isMentorEnabled || mentorApplication?.status === 'APPROVED' ? (
              <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-200 text-emerald-900 flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-emerald-950">
                      پرونده {mentorApplication?.trackingCode || trackingQuery}: تایید شده و آماده رزرو
                    </h3>
                    <p className="text-[11px] text-emerald-800">
                      پروفایل شما توسط ادمین تایید شده و می‌توانید زمان‌های آزاد خود را منتشر کنید.
                    </p>
                  </div>
                </div>
                <Link
                  to="/dashboard"
                  className="h-9 px-4 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs inline-flex items-center shrink-0"
                >
                  ورود به میز کار منتور
                </Link>
              </div>
            ) : mentorApplication?.status === 'PENDING' ? (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-200 text-amber-900 flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5 animate-pulse" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-[#2C1A11]">
                      پرونده {mentorApplication.trackingCode}: در انتظار بررسی و تماس ادمین
                    </h3>
                    <p className="text-[11px] text-[#5E4131]">
                      اطلاعات شما در پنل ادمین ثبت شده است و پس از بررسی سوابق و تماس هماهنگی تایید نهایی می‌گردد.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPortalView('wizard');
                    goToStep(5);
                  }}
                  className="h-9 px-4 rounded-full bg-white hover:bg-amber-100 border border-amber-400 text-amber-950 font-bold text-xs cursor-pointer shrink-0"
                >
                  مشاهده جزئیات پرونده
                </button>
              </div>
            ) : mentorApplication?.status === 'REJECTED' ? (
              <div className="bg-rose-50 border border-rose-300 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-200 text-rose-900 flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                      <circle cx="12" cy="12" r="10" />
                      <path d="M15 9l-6 6M9 9l6 6" strokeLinecap="round" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-rose-950">
                      پرونده {mentorApplication.trackingCode}: نیازمند اصلاح و ارسال مجدد
                    </h3>
                    <p className="text-[11px] text-rose-800">
                      {mentorApplication.adminNotes
                        ? `یادداشت ادمین: ${mentorApplication.adminNotes}`
                        : 'لطفاً فرم ثبت‌نام را بررسی، اصلاح و مجدداً ارسال نمایید.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPortalView('wizard');
                    goToStep(1);
                  }}
                  className="h-9 px-4 rounded-full bg-[#2C1A11] hover:bg-[#432A1C] text-white font-bold text-xs cursor-pointer shrink-0"
                >
                  اصلاح و ارسال مجدد
                </button>
              </div>
            ) : (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-200 text-amber-900 flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-black text-[#2C1A11]">
                      هنوز درخواستی برای این حساب ثبت نشده است
                    </h3>
                    <p className="text-[11px] text-[#5E4131]">
                      فرم ۵ مرحله‌ای را تکمیل و ارسال کنید تا اطلاعات شما به پنل ادمین فرستاده شود.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPortalView('wizard')}
                  className="h-9 px-4 rounded-full bg-white hover:bg-amber-100 border border-amber-400 text-amber-950 font-bold text-xs cursor-pointer shrink-0"
                >
                  تکمیل فرم ثبت‌نام
                </button>
              </div>
            )}
          </div>
        </section>
      )}
    </main>
  );
}

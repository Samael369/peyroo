import { MentorCatalogItem } from '../components/MentorCard';

export interface SkillDefinition {
  id: string;
  fa: string;
  en: string;
  aliases: string[];
}

export interface FieldDefinition {
  id: string;
  fa: string;
  en: string;
  aliases: string[];
  skills: SkillDefinition[];
}

export interface SkillLookup extends SkillDefinition {
  fieldId: string;
  fieldFa: string;
}

export interface EnrichedMentor extends MentorCatalogItem {
  fieldIds: string[];
  skillIds: string[];
}

export type MatchMode = 'all' | 'any';
export type SortMode = 'relevance' | 'rating' | 'price_asc' | 'reviews_desc';

export const FIELDS_TAXONOMY: FieldDefinition[] = [
  {
    id: 'backend-distributed',
    fa: 'بک‌اند و سیستم‌های توزیع‌شده',
    en: 'Backend & Distributed Systems',
    aliases: ['backend', 'distributed', 'بک اند', 'بک‌اند', 'سرور', 'توزیع شده', 'سیستم توزیع شده', 'concurrency', 'همروندی', 'api'],
    skills: [
      { id: 'distributed-systems', fa: 'سیستم‌های توزیع‌شده', en: 'Distributed Systems', aliases: ['distributed', 'توزیع شده', 'raft', 'consensus', 'partitioning', 'تراکنش توزیع شده'] },
      { id: 'golang', fa: 'Golang', en: 'Go', aliases: ['go', 'golang', 'گو', 'گولنگ', 'goroutine', 'همزمانی', 'همروندی'] },
      { id: 'java-spring', fa: 'Java / Spring', en: 'Java & Spring Boot', aliases: ['java', 'spring', 'spring boot', 'جاوا', 'اسپرینگ', 'jvm'] },
      { id: 'microservices', fa: 'Microservices', en: 'Microservices', aliases: ['میکروسرویس', 'میکروسرویس‌ها', 'saga', 'outbox', 'سرویس گرا'] },
      { id: 'kafka', fa: 'Kafka', en: 'Apache Kafka', aliases: ['کافکا', 'event driven', 'رویدادمحور', 'broker', 'پارتیشن'] },
      { id: 'grpc', fa: 'gRPC', en: 'gRPC & Protobuf', aliases: ['جی آر پی سی', 'protobuf', 'rpc'] },
    ],
  },
  {
    id: 'database-data',
    fa: 'پایگاه داده و مهندسی داده',
    en: 'Database & Data Engineering',
    aliases: ['database', 'db', 'data', 'sql', 'دیتابیس', 'پایگاه داده', 'مهندسی داده', 'داده', 'کشینگ'],
    skills: [
      { id: 'postgresql', fa: 'PostgreSQL', en: 'PostgreSQL', aliases: ['postgres', 'pg', 'پستگرس', 'پستگرس‌کیوال', 'sql', 'پایگاه داده رابطه‌ای'] },
      { id: 'database-internals', fa: 'Database Internals', en: 'Database Internals', aliases: ['internals', 'اینترنالز', 'mvcc', 'wal', 'b-tree', 'معماری داخلی'] },
      { id: 'query-tuning', fa: 'Query Tuning', en: 'Query Tuning', aliases: ['tuning', 'کوئری', 'ایندکس', 'index', 'explain', 'پرفورمنس کوئری', 'تیونینگ'] },
      { id: 'redis', fa: 'Redis', en: 'Redis', aliases: ['ردیس', 'کشینگ', 'کش', 'cache', 'caching'] },
      { id: 'clickhouse', fa: 'ClickHouse', en: 'ClickHouse', aliases: ['کلیک هاوس', 'کلیک‌هاوس', 'olap', 'تحلیل داده'] },
      { id: 'apache-spark', fa: 'Apache Spark', en: 'Apache Spark', aliases: ['spark', 'اسپارک', 'کلان داده', 'big data'] },
      { id: 'data-pipelines', fa: 'Data Pipelines', en: 'Data Pipelines', aliases: ['پایپلاین داده', 'etl', 'elt', 'airflow', 'dbt'] },
    ],
  },
  {
    id: 'cloud-sre',
    fa: 'کلاد، دوآپس و قابلیت اطمینان',
    en: 'Cloud, DevOps & SRE',
    aliases: ['cloud', 'devops', 'sre', 'infrastructure', 'کلاد', 'ابر', 'ابری', 'دوآپس', 'دواپس', 'زیرساخت', 'قابلیت اطمینان'],
    skills: [
      { id: 'kubernetes', fa: 'Kubernetes', en: 'Kubernetes (K8s)', aliases: ['k8s', 'کوبرنتیز', 'کوببرنتیز', 'کلاستر', 'helm'] },
      { id: 'docker', fa: 'Docker', en: 'Docker', aliases: ['داکر', 'کانتینر', 'container'] },
      { id: 'linux', fa: 'Linux', en: 'Linux Kernel', aliases: ['لینوکس', 'هسته لینوکس', 'kernel', 'ebpf'] },
      { id: 'observability', fa: 'Observability', en: 'Observability', aliases: ['مانیتورینگ', 'مشاهده‌پذیری', 'prometheus', 'grafana', 'لاگ'] },
      { id: 'opentelemetry', fa: 'OpenTelemetry', en: 'OpenTelemetry', aliases: ['otel', 'تلمتری', 'tracing', 'تریسینگ'] },
      { id: 'devops', fa: 'DevOps', en: 'DevOps', aliases: ['دوآپس', 'دواپس', 'عملیات', 'زیرساخت'] },
      { id: 'ci-cd', fa: 'CI/CD', en: 'CI/CD Pipelines', aliases: ['سی آی سی دی', 'استقرار خودکار', 'gitlab', 'github actions'] },
      { id: 'terraform', fa: 'Terraform', en: 'Terraform (IaC)', aliases: ['ترافرم', 'iac', 'زیرساخت به مثابه کد'] },
    ],
  },
  {
    id: 'frontend-web',
    fa: 'فرانت‌اند و معماری وب',
    en: 'Frontend & Web Architecture',
    aliases: ['frontend', 'front-end', 'web', 'ui', 'فرانت', 'فرانت اند', 'فرانت‌اند', 'وب', 'رابط کاربری'],
    skills: [
      { id: 'react', fa: 'React', en: 'React.js', aliases: ['ریاکت', 'ری‌اکت', 'reactjs', 'hooks', 'rsc'] },
      { id: 'nextjs', fa: 'Next.js', en: 'Next.js', aliases: ['نکست', 'nextjs', 'ssr', 'app router'] },
      { id: 'typescript', fa: 'TypeScript', en: 'TypeScript', aliases: ['ts', 'تایپ اسکریپت', 'تایپ‌اسکریپت', 'javascript', 'js'] },
      { id: 'design-systems', fa: 'Design Systems', en: 'Design Systems', aliases: ['دیزاین سیستم', 'طراحی سیستم', 'tailwind', 'a11y', 'دسترس‌پذیری', 'rtl', 'ui/ux'] },
      { id: 'web-performance', fa: 'Web Performance', en: 'Web Performance', aliases: ['پرفورمنس وب', 'core web vitals', 'سرعت وب', 'lcp'] },
      { id: 'micro-frontends', fa: 'Micro-Frontends', en: 'Micro-Frontends', aliases: ['میکروفرانت', 'میکروفرانت‌اند', 'module federation'] },
    ],
  },
  {
    id: 'ai-ml',
    fa: 'هوش مصنوعی، یادگیری ماشین و LLM',
    en: 'AI, Machine Learning & MLOps',
    aliases: ['ai', 'ml', 'llm', 'هوش مصنوعی', 'یادگیری ماشین', 'مدل زبانی', 'داده کاوی', 'mlops'],
    skills: [
      { id: 'llm-engineering', fa: 'LLM Engineering', en: 'LLM Engineering', aliases: ['llm', 'ال‌ال‌ام', 'مدل زبانی', 'ایجنت', 'agent', 'prompt'] },
      { id: 'rag', fa: 'RAG', en: 'RAG & Vector Search', aliases: ['رگ', 'vector db', 'embeddings', 'بازیابی دانش', 'qdrant'] },
      { id: 'pytorch', fa: 'PyTorch', en: 'PyTorch', aliases: ['پایتورچ', 'deep learning', 'یادگیری عمیق', 'یادگیری ماشین'] },
      { id: 'mlops', fa: 'MLOps', en: 'MLOps', aliases: ['ام ال اپس', 'ام‌ال‌اپس', 'vllm', 'استقرار مدل', 'serving'] },
      { id: 'persian-nlp', fa: 'NLP فارسی', en: 'Persian NLP', aliases: ['nlp', 'پردازش زبان طبیعی', 'فارسی', 'متن'] },
      { id: 'recommender-systems', fa: 'Recommender Systems', en: 'Recommender Systems', aliases: ['پیشنهادگر', 'سیستم پیشنهادگر', 'ranking', 'شخصی‌سازی'] },
    ],
  },
  {
    id: 'security-appsec',
    fa: 'امنیت نرم‌افزار و رمزنگاری',
    en: 'Security, AppSec & DevSecOps',
    aliases: ['security', 'appsec', 'devsecops', 'infosec', 'امنیت', 'امنیت نرم‌افزار', 'سایبری', 'رمزنگاری'],
    skills: [
      { id: 'appsec', fa: 'AppSec', en: 'Application Security', aliases: ['امنیت اپلیکیشن', 'امنیت نرم‌افزار', 'devsecops', 'secure coding'] },
      { id: 'owasp', fa: 'OWASP', en: 'OWASP Top 10 & ASVS', aliases: ['اواسپ', 'asvs', 'xss', 'sqli', 'csrf'] },
      { id: 'iam-oauth2', fa: 'IAM & OAuth2', en: 'IAM, OAuth2 & OIDC', aliases: ['oauth', 'oidc', 'jwt', 'rbac', 'احراز هویت', 'sso'] },
      { id: 'penetration-testing', fa: 'Penetration Testing', en: 'Penetration Testing', aliases: ['pentest', 'پنتست', 'تست نفوذ', 'ممیزی امنیتی'] },
      { id: 'cryptography', fa: 'Cryptography', en: 'Applied Cryptography', aliases: ['رمزنگاری', 'tls', 'kms', 'hashing', 'امضای دیجیتال'] },
      { id: 'zero-trust', fa: 'Zero Trust', en: 'Zero Trust Architecture', aliases: ['زیرو تراست', 'اعتماد صفر', 'mtls', 'امنیت شبکه'] },
    ],
  },
  {
    id: 'mobile',
    fa: 'توسعه موبایل',
    en: 'Mobile Engineering',
    aliases: ['mobile', 'android', 'ios', 'موبایل', 'اپلیکیشن موبایل', 'اندروید', 'کراس پلتفرم'],
    skills: [
      { id: 'android-kotlin', fa: 'Android / Kotlin', en: 'Android & Kotlin', aliases: ['android', 'kotlin', 'اندروید', 'کاتلین', 'compose'] },
      { id: 'ios-swift', fa: 'iOS / Swift', en: 'iOS & SwiftUI', aliases: ['ios', 'swift', 'swiftui', 'آی‌اواس', 'سوئیفت'] },
      { id: 'flutter', fa: 'Flutter', en: 'Flutter & Dart', aliases: ['فلاتر', 'dart', 'دارت'] },
      { id: 'react-native', fa: 'React Native', en: 'React Native', aliases: ['ریاکت نیتیو', 'ری‌اکت نیتیو', 'rn'] },
      { id: 'mobile-architecture', fa: 'Mobile Architecture', en: 'Mobile Architecture', aliases: ['معماری موبایل', 'offline-first', 'سوپراپلیکیشن'] },
    ],
  },
  {
    id: 'leadership-arch',
    fa: 'معماری سیستم و راهبری فنی',
    en: 'System Architecture & Tech Leadership',
    aliases: ['architecture', 'leadership', 'management', 'معماری', 'معماری سیستم', 'راهبری فنی', 'مدیریت فنی', 'ارتقا', 'staff'],
    skills: [
      { id: 'system-design', fa: 'System Design', en: 'System Design', aliases: ['سیستم دیزاین', 'طراحی سیستم', 'معماری سیستم', 'مقیاس‌پذیری'] },
      { id: 'ddd', fa: 'DDD', en: 'Domain-Driven Design', aliases: ['دامنه محور', 'bounded context', 'معماری تمیز', 'clean architecture'] },
      { id: 'engineering-management', fa: 'Engineering Management', en: 'Engineering Management', aliases: ['مدیریت فنی', 'تیم لید', 'tech lead', 'رهبری تیم', 'em'] },
      { id: 'staff-career', fa: 'Staff+ Career', en: 'Staff+ & Senior Career', aliases: ['نقشه راه ارتقا', 'ارتقای شغلی', 'principal', 'مصاحبه ارشد'] },
      { id: 'code-review-adr', fa: 'Code Review & ADR', en: 'Code Review & ADR', aliases: ['بازبینی کد', 'کد ریویو', 'adr', 'بدهی فنی', 'ریفکتورینگ'] },
    ],
  },
];

export const FIELD_BY_ID: Record<string, FieldDefinition> = {};
export const SKILL_BY_ID: Record<string, SkillLookup> = {};

for (const field of FIELDS_TAXONOMY) {
  FIELD_BY_ID[field.id] = field;
  for (const skill of field.skills) {
    SKILL_BY_ID[skill.id] = { ...skill, fieldId: field.id, fieldFa: field.fa };
  }
}

export function normalizeSearchText(str: string | null | undefined): string {
  if (!str) return '';
  return String(str)
    .toLowerCase()
    .replace(/[ي]/g, 'ی')
    .replace(/[ى]/g, 'ی')
    .replace(/[ك]/g, 'ک')
    .replace(/[ة]/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\u200c\-_./]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactSearchText(str: string | null | undefined): string {
  return normalizeSearchText(str).replace(/\s+/g, '');
}

export function matchesSearchTerm(target: string, rawQuery: string): boolean {
  const nQuery = normalizeSearchText(rawQuery);
  if (!nQuery) return true;
  const cQuery = nQuery.replace(/\s+/g, '');
  const nTarget = normalizeSearchText(target);
  if (nTarget.includes(nQuery)) return true;
  if (cQuery && compactSearchText(target).includes(cQuery)) return true;
  return false;
}

export function findSkillByTagOrName(rawTag: string): SkillLookup | null {
  const nTag = normalizeSearchText(rawTag);
  if (!nTag) return null;

  for (const skill of Object.values(SKILL_BY_ID)) {
    if (
      normalizeSearchText(skill.id) === nTag ||
      normalizeSearchText(skill.fa) === nTag ||
      normalizeSearchText(skill.en) === nTag ||
      skill.aliases.some((a) => normalizeSearchText(a) === nTag)
    ) {
      return skill;
    }
  }

  for (const skill of Object.values(SKILL_BY_ID)) {
    if (
      matchesSearchTerm(skill.fa, rawTag) ||
      matchesSearchTerm(skill.en, rawTag) ||
      skill.aliases.some((a) => matchesSearchTerm(a, rawTag))
    ) {
      return skill;
    }
  }
  return null;
}

export function enrichMentorWithTaxonomy(mentor: MentorCatalogItem): EnrichedMentor {
  const skillSet = new Set<string>();
  const fieldSet = new Set<string>();

  for (const tag of mentor.expertiseTags) {
    const matchedSkill = findSkillByTagOrName(tag);
    if (matchedSkill) {
      skillSet.add(matchedSkill.id);
      fieldSet.add(matchedSkill.fieldId);
    }

    for (const field of FIELDS_TAXONOMY) {
      if (
        normalizeSearchText(field.id) === normalizeSearchText(tag) ||
        matchesSearchTerm(field.fa, tag) ||
        matchesSearchTerm(field.en, tag) ||
        field.aliases.some((a) => normalizeSearchText(a) === normalizeSearchText(tag))
      ) {
        fieldSet.add(field.id);
      }
    }
  }

  // Also infer field from headline if tags were narrow
  for (const field of FIELDS_TAXONOMY) {
    if (
      matchesSearchTerm(mentor.headline, field.fa) ||
      field.aliases.some((a) => matchesSearchTerm(mentor.headline, a))
    ) {
      fieldSet.add(field.id);
    }
  }

  return {
    ...mentor,
    fieldIds: Array.from(fieldSet),
    skillIds: Array.from(skillSet),
  };
}

export function countMentorsForField(mentors: EnrichedMentor[], fieldId: string): number {
  return mentors.filter((m) => m.fieldIds.includes(fieldId)).length;
}

export function countMentorsForSkill(mentors: EnrichedMentor[], skillId: string): number {
  return mentors.filter((m) => m.skillIds.includes(skillId)).length;
}

export interface AutocompleteOption {
  kind: 'field' | 'skill' | 'mentor';
  id: string;
  label: string;
  subLabel: string;
  countText: string;
  isSelected: boolean;
}

export interface AutocompleteResult {
  isEmptyQuery: boolean;
  fields: AutocompleteOption[];
  skills: AutocompleteOption[];
  mentors: AutocompleteOption[];
  flatOptions: AutocompleteOption[];
}

export function buildAutocompleteGroups(
  mentors: EnrichedMentor[],
  rawQuery: string,
  selectedFields: string[],
  selectedSkills: string[],
): AutocompleteResult {
  const q = rawQuery.trim();

  if (!q) {
    const defaultFields = FIELDS_TAXONOMY.slice(0, 4).map<AutocompleteOption>((f) => ({
      kind: 'field',
      id: f.id,
      label: f.fa,
      subLabel: f.en,
      countText: `${countMentorsForField(mentors, f.id)} منتور`,
      isSelected: selectedFields.includes(f.id),
    }));

    const featuredSkillIds = [
      'distributed-systems',
      'postgresql',
      'react',
      'llm-engineering',
      'kubernetes',
      'appsec',
    ];
    const defaultSkills = featuredSkillIds
      .map((id) => SKILL_BY_ID[id])
      .filter((s): s is SkillLookup => Boolean(s))
      .map<AutocompleteOption>((s) => ({
        kind: 'skill',
        id: s.id,
        label: s.fa,
        subLabel: s.fieldFa,
        countText: `${countMentorsForSkill(mentors, s.id)} منتور`,
        isSelected: selectedSkills.includes(s.id),
      }));

    return {
      isEmptyQuery: true,
      fields: defaultFields,
      skills: defaultSkills,
      mentors: [],
      flatOptions: [...defaultFields, ...defaultSkills],
    };
  }

  const matchedFields = FIELDS_TAXONOMY.filter(
    (field) =>
      matchesSearchTerm(field.fa, q) ||
      matchesSearchTerm(field.en, q) ||
      field.aliases.some((alias) => matchesSearchTerm(alias, q)),
  )
    .slice(0, 4)
    .map<AutocompleteOption>((f) => ({
      kind: 'field',
      id: f.id,
      label: f.fa,
      subLabel: f.en,
      countText: `${countMentorsForField(mentors, f.id)} منتور`,
      isSelected: selectedFields.includes(f.id),
    }));

  const matchedSkills = Object.values(SKILL_BY_ID)
    .filter(
      (skill) =>
        matchesSearchTerm(skill.fa, q) ||
        matchesSearchTerm(skill.en, q) ||
        skill.aliases.some((alias) => matchesSearchTerm(alias, q)),
    )
    .slice(0, 6)
    .map<AutocompleteOption>((s) => ({
      kind: 'skill',
      id: s.id,
      label: s.fa,
      subLabel: s.fieldFa,
      countText: `${countMentorsForSkill(mentors, s.id)} منتور`,
      isSelected: selectedSkills.includes(s.id),
    }));

  const matchedMentors = mentors
    .filter(
      (mentor) =>
        matchesSearchTerm(mentor.fullName, q) ||
        matchesSearchTerm(mentor.headline, q) ||
        mentor.expertiseTags.some((t) => matchesSearchTerm(t, q)) ||
        mentor.skillIds.some((sId) => {
          const s = SKILL_BY_ID[sId];
          return (
            s &&
            (matchesSearchTerm(s.fa, q) ||
              matchesSearchTerm(s.en, q) ||
              s.aliases.some((a) => matchesSearchTerm(a, q)))
          );
        }),
    )
    .slice(0, 4)
    .map<AutocompleteOption>((m) => ({
      kind: 'mentor',
      id: m.mentorId,
      label: m.fullName,
      subLabel: m.headline,
      countText: m.expertiseTags.slice(0, 2).join(' • '),
      isSelected: false,
    }));

  return {
    isEmptyQuery: false,
    fields: matchedFields,
    skills: matchedSkills,
    mentors: matchedMentors,
    flatOptions: [...matchedFields, ...matchedSkills, ...matchedMentors],
  };
}

export function computeFilteredMentors(
  mentors: EnrichedMentor[],
  state: {
    selectedFields: string[];
    selectedSkills: string[];
    query: string;
    matchMode: MatchMode;
    sortBy: SortMode;
  },
): EnrichedMentor[] {
  const q = state.query.trim();
  const tokens: Array<{ type: 'field' | 'skill'; id: string }> = [
    ...state.selectedFields.map((id) => ({ type: 'field' as const, id })),
    ...state.selectedSkills.map((id) => ({ type: 'skill' as const, id })),
  ];

  const scored: Array<{ mentor: EnrichedMentor; score: number }> = [];

  for (const mentor of mentors) {
    // 1. Multi-token filter (AND vs OR)
    if (tokens.length > 0) {
      const matchesToken = (tok: { type: 'field' | 'skill'; id: string }) =>
        tok.type === 'field' ? mentor.fieldIds.includes(tok.id) : mentor.skillIds.includes(tok.id);
      const tokenPass =
        state.matchMode === 'all' ? tokens.every(matchesToken) : tokens.some(matchesToken);
      if (!tokenPass) continue;
    }

    // 2. Free-text query + relevance scoring
    let score = 0;
    if (tokens.length > 0) {
      const matchedCount = tokens.filter((t) =>
        t.type === 'field' ? mentor.fieldIds.includes(t.id) : mentor.skillIds.includes(t.id),
      ).length;
      score += matchedCount * 25;
    }

    if (q) {
      let queryScore = 0;
      if (matchesSearchTerm(mentor.fullName, q)) queryScore += 55;
      if (matchesSearchTerm(mentor.headline, q)) queryScore += 35;

      for (const tag of mentor.expertiseTags) {
        if (normalizeSearchText(tag) === normalizeSearchText(q)) queryScore += 65;
        else if (matchesSearchTerm(tag, q)) queryScore += 35;
      }

      for (const fId of mentor.fieldIds) {
        const f = FIELD_BY_ID[fId];
        if (
          f &&
          (matchesSearchTerm(f.fa, q) ||
            matchesSearchTerm(f.en, q) ||
            f.aliases.some((a) => matchesSearchTerm(a, q)))
        ) {
          queryScore += 40;
        }
      }

      for (const sId of mentor.skillIds) {
        const s = SKILL_BY_ID[sId];
        if (s) {
          const exact =
            normalizeSearchText(s.fa) === normalizeSearchText(q) ||
            normalizeSearchText(s.en) === normalizeSearchText(q);
          if (exact) queryScore += 75;
          else if (
            matchesSearchTerm(s.fa, q) ||
            matchesSearchTerm(s.en, q) ||
            s.aliases.some((a) => matchesSearchTerm(a, q))
          ) {
            queryScore += 45;
          }
        }
      }

      if (queryScore === 0) continue;
      score += queryScore;
    }

    scored.push({ mentor, score: score + mentor.averageRating });
  }

  scored.sort((a, b) => {
    if (state.sortBy === 'rating') return b.mentor.averageRating - a.mentor.averageRating;
    if (state.sortBy === 'price_asc') return a.mentor.baseSessionRate - b.mentor.baseSessionRate;
    if (state.sortBy === 'reviews_desc') return b.mentor.totalReviewsCount - a.mentor.totalReviewsCount;
    return b.score - a.score;
  });

  return scored.map((item) => item.mentor);
}

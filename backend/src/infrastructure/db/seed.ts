import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import { pool, withTransaction } from './pool.js';

const DEMO_PASSWORD = 'Password123!';

interface SeedMentor {
  email: string;
  fullName: string;
  headline: string;
  biography: string;
  expertiseTags: string[];
  baseSessionRate: number;
  defaultMeetingUrl: string;
  slotOffsetsHours: number[];
}

const DEMO_MENTORS: SeedMentor[] = [
  {
    email: 'behnood@peyroo.ir',
    fullName: 'بهنود دهقان',
    headline: 'معمار ارشد سیستم و راهبر زیرساخت',
    biography:
      'بیش از ۹ سال سابقه در طراحی موتورهای همروند، دیتابیس‌های مقیاس‌پذیر و توزیع‌شده با Go و PostgreSQL در سیستم‌های فین‌تک با TPS بالا.',
    expertiseTags: ['Distributed Systems', 'PostgreSQL', 'Kafka', 'Golang', 'gRPC', 'System Design'],
    baseSessionRate: 250000,
    defaultMeetingUrl: 'https://meet.jit.si/peyroo-behnood-room',
    slotOffsetsHours: [30, 54, 78],
  },
  {
    email: 'mostafa@peyroo.ir',
    fullName: 'مصطفی سدیدی',
    headline: 'معمار داده و مهندس عملکرد دیتابیس',
    biography:
      'تخصص در تیونینگ ایندکس‌ها، بهینه‌سازی کوئری‌های پیچیده، معماری ذخیره‌سازی، کشینگ چندلایه با Redis و مدیریت تراکنش‌های بحرانی.',
    expertiseTags: ['Database Internals', 'Query Tuning', 'Redis', 'PostgreSQL', 'ClickHouse'],
    baseSessionRate: 280000,
    defaultMeetingUrl: 'https://meet.jit.si/peyroo-mostafa-room',
    slotOffsetsHours: [34, 58, 82],
  },
  {
    email: 'abolfazl@peyroo.ir',
    fullName: 'ابوالفضل سمرقندی',
    headline: 'راهبر قابلیت اطمینان زیرساخت (SRE)',
    biography:
      'مشاوره در زمینه مهاجرت ابری، خودکارسازی زیرساخت با Kubernetes، عیب‌یابی هسته لینوکس و پیاده‌سازی سیستم‌های Observability با OpenTelemetry.',
    expertiseTags: ['Kubernetes', 'Observability', 'Linux', 'DevOps', 'Docker', 'OpenTelemetry'],
    baseSessionRate: 260000,
    defaultMeetingUrl: 'https://meet.jit.si/peyroo-abolfazl-room',
    slotOffsetsHours: [38, 62],
  },
  {
    email: 'sara@peyroo.ir',
    fullName: 'سارا راد',
    headline: 'معمار ارشد فرانت‌اند و دیزاین سیستم',
    biography:
      'بیش از ۸ سال تجربه در معماری اپلیکیشن‌های وب با React و Next.js، ساخت دیزاین‌سیستم‌های RTL دسترس‌پذیر و بهینه‌سازی Core Web Vitals.',
    expertiseTags: ['React', 'Next.js', 'TypeScript', 'Design Systems', 'Web Performance'],
    baseSessionRate: 240000,
    defaultMeetingUrl: 'https://meet.jit.si/peyroo-sara-room',
    slotOffsetsHours: [48, 72, 96],
  },
  {
    email: 'kianoush@peyroo.ir',
    fullName: 'کیانوش فرهادی',
    headline: 'مهندس اصلی هوش مصنوعی و سیستم‌های LLM',
    biography:
      'طراحی و استقرار مدل‌های زبانی فارسی، معماری RAG با بازیابی هیبریدی، پایپلاین‌های آموزش با PyTorch و زیرساخت MLOps با هزینه بهینه.',
    expertiseTags: ['LLM Engineering', 'RAG', 'PyTorch', 'MLOps', 'NLP فارسی', 'Data Pipelines'],
    baseSessionRate: 320000,
    defaultMeetingUrl: 'https://meet.jit.si/peyroo-kianoush-room',
    slotOffsetsHours: [42, 68],
  },
  {
    email: 'niloofar@peyroo.ir',
    fullName: 'نیلوفر کاظمی',
    headline: 'معمار امنیت نرم‌افزار و راهبر AppSec',
    biography:
      'ممیزی امنیتی سرویس‌های بانکی و پرداخت، پیاده‌سازی استاندارد OWASP ASVS، معماری احراز هویت OAuth2/OIDC و استقرار خط‌لوله امن DevSecOps.',
    expertiseTags: ['AppSec', 'OWASP', 'IAM & OAuth2', 'Penetration Testing', 'Cryptography', 'Zero Trust'],
    baseSessionRate: 290000,
    defaultMeetingUrl: 'https://meet.jit.si/peyroo-niloofar-room',
    slotOffsetsHours: [46, 74],
  },
  {
    email: 'pouya@peyroo.ir',
    fullName: 'پویا رضایی',
    headline: 'راهبر فنی موبایل و معماری کلاینت',
    biography:
      'ساخت و مقیاس‌دهی سوپراپلیکیشن‌های موبایل با بیش از ۵ میلیون کاربر فعال؛ تخصص در معماری آفلاین‌فرست، Kotlin، SwiftUI و فلاتر.',
    expertiseTags: ['Android / Kotlin', 'iOS / Swift', 'Flutter', 'React Native', 'Mobile Architecture'],
    baseSessionRate: 230000,
    defaultMeetingUrl: 'https://meet.jit.si/peyroo-pouya-room',
    slotOffsetsHours: [52, 84],
  },
  {
    email: 'amirhossein@peyroo.ir',
    fullName: 'امیرحسین مرادی',
    headline: 'معمار میکروسرویس و مهندس ارشد جاوا',
    biography:
      'طراحی سیستم‌های بانکی و فروشگاهی با Java/Spring Boot، پیاده‌سازی Domain-Driven Design، الگوی Outbox با Kafka و ریفکتورینگ مونولیت‌های بزرگ.',
    expertiseTags: ['Java / Spring', 'Microservices', 'DDD', 'Kafka', 'Code Review & ADR'],
    baseSessionRate: 220000,
    defaultMeetingUrl: 'https://meet.jit.si/peyroo-amirhossein-room',
    slotOffsetsHours: [56, 88],
  },
  {
    email: 'mahsa@peyroo.ir',
    fullName: 'مهسا شریفی',
    headline: 'مدیر مهندسی و راهبر معماری سازمانی (Staff+)',
    biography:
      'هدایت تیم‌های چندتخصصی، تدوین نقشه راه رشد مهندسان ارشد و Staff+، بازبینی تصمیمات کلیدی معماری (ADR) و هم‌راستاسازی فنی با اهداف محصول.',
    expertiseTags: ['Engineering Management', 'Staff+ Career', 'System Design', 'Code Review & ADR', 'DDD'],
    baseSessionRate: 300000,
    defaultMeetingUrl: 'https://meet.jit.si/peyroo-mahsa-room',
    slotOffsetsHours: [60, 92],
  },
];

export async function runSeed(): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO user_accounts (email, password_hash, full_name, is_mentee_enabled, is_mentor_enabled)
       VALUES ($1, $2, $3, TRUE, FALSE)
       ON CONFLICT (email) DO NOTHING`,
      ['mentee@peyroo.ir', passwordHash, 'امیر حسینی'],
    );

    await client.query(
      `INSERT INTO user_accounts (email, password_hash, full_name, is_mentee_enabled, is_mentor_enabled, is_admin)
       VALUES ($1, $2, $3, TRUE, FALSE, TRUE)
       ON CONFLICT (email) DO UPDATE SET is_admin = TRUE, full_name = EXCLUDED.full_name`,
      ['admin@peyroo.ir', passwordHash, 'مدیر پلتفرم پیرو'],
    );

    for (const mentor of DEMO_MENTORS) {
      await client.query(
        `INSERT INTO user_accounts (email, password_hash, full_name, is_mentee_enabled, is_mentor_enabled)
         VALUES ($1, $2, $3, TRUE, TRUE)
         ON CONFLICT (email) DO UPDATE SET is_mentor_enabled = TRUE`,
        [mentor.email, passwordHash, mentor.fullName],
      );

      const userRes = await client.query<{ id: string }>(
        `SELECT id FROM user_accounts WHERE email = $1`,
        [mentor.email],
      );
      const userId = userRes.rows[0].id;

      await client.query(
        `INSERT INTO mentor_profiles
           (user_id, headline, biography, expertise_tags, base_session_rate, currency, default_meeting_url)
         VALUES ($1, $2, $3, $4, $5, 'IRR', $6)
         ON CONFLICT (user_id) DO UPDATE SET
           headline = EXCLUDED.headline,
           biography = EXCLUDED.biography,
           expertise_tags = EXCLUDED.expertise_tags,
           base_session_rate = EXCLUDED.base_session_rate`,
        [
          userId,
          mentor.headline,
          mentor.biography,
          mentor.expertiseTags,
          mentor.baseSessionRate,
          mentor.defaultMeetingUrl,
        ],
      );

      const profileRes = await client.query<{ id: string }>(
        `SELECT id FROM mentor_profiles WHERE user_id = $1`,
        [userId],
      );
      const mentorId = profileRes.rows[0].id;

      const existingSlots = await client.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM availability_slots
         WHERE mentor_id = $1 AND status = 'OPEN' AND start_time > NOW()`,
        [mentorId],
      );

      if (Number(existingSlots.rows[0]?.count ?? 0) === 0) {
        for (const offsetHours of mentor.slotOffsetsHours) {
          const start = new Date(Date.now() + offsetHours * 60 * 60 * 1000);
          start.setMinutes(0, 0, 0);
          const end = new Date(start.getTime() + 45 * 60 * 1000);

          await client.query(
            `INSERT INTO availability_slots
               (mentor_id, start_time, end_time, duration_minutes, status, session_rate, currency, meeting_url)
             VALUES ($1, $2, $3, 45, 'OPEN', $4, 'IRR', $5)`,
            [mentorId, start, end, mentor.baseSessionRate, mentor.defaultMeetingUrl],
          );
        }
      }
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runSeed()
    .then(async () => {
      await pool.end();
      console.log('[seed] Demo data seeded (9 mentors across 8 fields, password: Password123!).');
    })
    .catch(async (err) => {
      console.error('[seed] Failed:', err);
      await pool.end();
      process.exit(1);
    });
}

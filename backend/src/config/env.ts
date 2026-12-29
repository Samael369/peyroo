import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  PG_SCHEMA: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/).optional(),
  REDIS_URL: z.string().optional().default(''),
  REDIS_KEY_PREFIX: z.string().optional().default(''),
  EMAIL_WEBHOOK_URL: z.string().optional().default(''),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  WEBHOOK_SIGNING_SECRET: z.string().min(16, 'WEBHOOK_SIGNING_SECRET must be at least 16 characters'),
  ALLOWED_ORIGINS: z.string().default('http://localhost:5173'),
  ENABLE_MOCK_GATEWAY: z.enum(['true', 'false']).optional(),
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),
  FRONTEND_DIST_DIR: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const enableMockGateway =
  parsed.data.ENABLE_MOCK_GATEWAY === 'true'
    ? true
    : parsed.data.ENABLE_MOCK_GATEWAY === 'false'
      ? false
      : parsed.data.NODE_ENV !== 'production';

const cookieSecure =
  parsed.data.COOKIE_SECURE === 'true'
    ? true
    : parsed.data.COOKIE_SECURE === 'false'
      ? false
      : parsed.data.NODE_ENV === 'production';

export const env = {
  ...parsed.data,
  enableMockGateway,
  cookieSecure,
  allowedOriginsList: parsed.data.ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};

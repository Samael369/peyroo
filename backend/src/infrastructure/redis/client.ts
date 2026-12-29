import { Redis } from 'ioredis';
import RedisMock from 'ioredis-mock';
import { env } from '../../config/env.js';

const prefix = env.REDIS_KEY_PREFIX;

function createRedisClient(): Redis {
  if (env.REDIS_URL) {
    return new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
    });
  }
  if (env.NODE_ENV === 'production') {
    throw new Error('REDIS_URL is required in production environment.');
  }
  // shortcut: in-process ioredis-mock for local dev/test; production sets REDIS_URL (Docker Compose Redis or managed Redis)
  return new (RedisMock as unknown as new () => Redis)();
}

export const redis = createRedisClient();

const holdKey = (slotId: string) => `${prefix}slot:hold:${slotId}`;
const revokedKey = (jti: string) => `${prefix}auth:revoked:${jti}`;

export async function acquireSlotHold(
  slotId: string,
  bookingId: string,
  ttlSeconds = 900,
): Promise<boolean> {
  const res = await redis.set(holdKey(slotId), bookingId, 'EX', ttlSeconds, 'NX');
  return res === 'OK';
}

export async function setSlotHoldValue(
  slotId: string,
  bookingId: string,
  ttlSeconds = 900,
): Promise<void> {
  await redis.set(holdKey(slotId), bookingId, 'EX', ttlSeconds);
}

export async function getSlotHoldTtl(slotId: string): Promise<number> {
  const ttl = await redis.ttl(holdKey(slotId));
  return ttl > 0 ? ttl : 0;
}

export async function releaseSlotHold(slotId: string): Promise<void> {
  await redis.del(holdKey(slotId));
}

export async function revokeToken(jti: string, ttlSeconds: number): Promise<void> {
  if (ttlSeconds <= 0) return;
  await redis.set(revokedKey(jti), '1', 'EX', ttlSeconds);
}

export async function isTokenRevoked(jti: string): Promise<boolean> {
  const exists = await redis.exists(revokedKey(jti));
  return exists === 1;
}

export async function setExValue(key: string, value: string, ttlSeconds: number): Promise<void> {
  await redis.set(`${prefix}${key}`, value, 'EX', ttlSeconds);
}

export async function getExValue(key: string): Promise<string | null> {
  return redis.get(`${prefix}${key}`);
}

export async function delKey(key: string): Promise<void> {
  await redis.del(`${prefix}${key}`);
}

export async function incrementRateLimit(key: string, windowSeconds: number): Promise<{ count: number; ttl: number }> {
  const namespaced = `${prefix}ratelimit:${key}`;
  const count = await redis.incr(namespaced);
  let ttl = await redis.ttl(namespaced);
  if (count === 1 || ttl < 0) {
    await redis.expire(namespaced, windowSeconds);
    ttl = windowSeconds;
  }
  return { count, ttl };
}

import { query, Queryable } from '../../infrastructure/db/pool.js';

export interface NotificationRecord {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  link_url: string | null;
  is_read: boolean;
  created_at: Date;
}

export function serializeNotification(row: NotificationRecord) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    linkUrl: row.link_url,
    isRead: row.is_read,
    createdAt: row.created_at.toISOString(),
  };
}

export async function insertNotification(
  data: {
    userId: string;
    type: string;
    title: string;
    body: string;
    linkUrl?: string | null;
  },
  db: Queryable = { query },
): Promise<NotificationRecord> {
  const res = await db.query<NotificationRecord>(
    `INSERT INTO notifications (user_id, type, title, body, link_url)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, user_id, type, title, body, link_url, is_read, created_at`,
    [data.userId, data.type, data.title, data.body, data.linkUrl ?? null],
  );
  return res.rows[0];
}

export async function listNotificationsByUser(
  userId: string,
  limit = 30,
  db: Queryable = { query },
): Promise<NotificationRecord[]> {
  const res = await db.query<NotificationRecord>(
    `SELECT id, user_id, type, title, body, link_url, is_read, created_at
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [userId, limit],
  );
  return res.rows;
}

export async function countUnreadNotifications(
  userId: string,
  db: Queryable = { query },
): Promise<number> {
  const res = await db.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count
     FROM notifications
     WHERE user_id = $1 AND is_read = FALSE`,
    [userId],
  );
  return Number(res.rows[0]?.count ?? 0);
}

export async function markNotificationAsRead(
  userId: string,
  notificationId: string,
  db: Queryable = { query },
): Promise<NotificationRecord | null> {
  const res = await db.query<NotificationRecord>(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE id = $1 AND user_id = $2
     RETURNING id, user_id, type, title, body, link_url, is_read, created_at`,
    [notificationId, userId],
  );
  return res.rows[0] ?? null;
}

export async function markAllNotificationsAsRead(
  userId: string,
  db: Queryable = { query },
): Promise<void> {
  await db.query(
    `UPDATE notifications
     SET is_read = TRUE
     WHERE user_id = $1 AND is_read = FALSE`,
    [userId],
  );
}

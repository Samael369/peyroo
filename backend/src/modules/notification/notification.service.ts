import { Queryable } from '../../infrastructure/db/pool.js';
import { NotFoundError } from '../../shared/errors.js';
import {
  countUnreadNotifications,
  insertNotification,
  listNotificationsByUser,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  serializeNotification,
} from './notification.repository.js';

export async function notifyUser(
  input: {
    userId: string;
    type: string;
    title: string;
    body: string;
    linkUrl?: string | null;
  },
  db?: Queryable,
) {
  const row = await insertNotification(input, db);
  return serializeNotification(row);
}

export async function getMyNotifications(userId: string) {
  const [rows, unreadCount] = await Promise.all([
    listNotificationsByUser(userId, 30),
    countUnreadNotifications(userId),
  ]);
  return {
    notifications: rows.map(serializeNotification),
    unreadCount,
  };
}

export async function readNotification(userId: string, notificationId: string) {
  const row = await markNotificationAsRead(userId, notificationId);
  if (!row) {
    throw new NotFoundError('NOTIFICATION_NOT_FOUND', 'اعلان مورد نظر یافت نشد.');
  }
  const unreadCount = await countUnreadNotifications(userId);
  return {
    notification: serializeNotification(row),
    unreadCount,
  };
}

export async function readAllNotifications(userId: string) {
  await markAllNotificationsAsRead(userId);
  return { unreadCount: 0 };
}

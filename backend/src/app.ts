import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { csrfGuard } from './middleware/csrfGuard.js';
import { errorHandler } from './middleware/errorHandler.js';
import { bookingsRouter } from './modules/booking/booking.routes.js';
import { adminUsersRouter, authRouter, usersRouter } from './modules/identity/identity.routes.js';
import { mentorProfileRouter, mentorsRouter } from './modules/mentor/mentor.routes.js';
import {
  adminMentorApplicationsRouter,
  mentorApplicationsRouter,
} from './modules/mentorApplication/mentorApplication.routes.js';
import { mockGatewayRouter, paymentsRouter } from './modules/payment/payment.routes.js';
import { notificationsRouter } from './modules/notification/notification.routes.js';
import { adminReviewsRouter, mentorReviewsRouter, reviewsRouter } from './modules/review/review.routes.js';
import { slotsRouter } from './modules/slot/slot.routes.js';
import { adminWalletRouter, walletRouter } from './modules/wallet/wallet.routes.js';
import { sendError, sendSuccess } from './shared/response.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'img-src': ["'self'", 'data:', 'https:'],
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
        },
      },
    }),
  );
  app.use(
    cors({
      origin: env.allowedOriginsList,
      credentials: true,
    }),
  );
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request).rawBody = buf;
      },
    }),
  );
  app.use((req, res, next) => {
    const incomingId = req.get('X-Request-Id');
    const requestId = incomingId && incomingId.length <= 128 ? incomingId : crypto.randomUUID();
    res.setHeader('X-Request-Id', requestId);
    res.locals.requestId = requestId;
    next();
  });
  app.use(cookieParser());
  app.use(csrfGuard);

  app.get('/api/health', (_req, res) => {
    sendSuccess(res, { status: 'ok', service: 'peyroo-backend' }, 200);
  });

  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/users', mentorProfileRouter);
  app.use('/api/mentor-applications', mentorApplicationsRouter);
  app.use('/api/admin', adminMentorApplicationsRouter);
  app.use('/api/admin', adminUsersRouter);
  app.use('/api/admin', adminWalletRouter);
  app.use('/api/admin', adminReviewsRouter);
  app.use('/api/wallet', walletRouter);
  app.use('/api/mentors', mentorReviewsRouter);
  app.use('/api/mentors', mentorsRouter);
  app.use('/api/slots', slotsRouter);
  app.use('/api/bookings', bookingsRouter);
  app.use('/api/payments', paymentsRouter);
  if (env.enableMockGateway) {
    app.use('/api/mock-gateway', mockGatewayRouter);
  }
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/reviews', reviewsRouter);

  app.use('/api', (_req, res) => {
    sendError(res, 404, 'ROUTE_NOT_FOUND', 'API endpoint not found.');
  });

  const frontendDistDir = resolveFrontendDistDir();
  if (frontendDistDir) {
    app.use(express.static(frontendDistDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(frontendDistDir, 'index.html'));
    });
  } else {
    app.use((_req, res) => {
      sendError(res, 404, 'ROUTE_NOT_FOUND', 'API endpoint not found.');
    });
  }

  app.use(errorHandler);
  return app;
}

function resolveFrontendDistDir(): string | null {
  const candidates = [
    env.FRONTEND_DIST_DIR ? path.resolve(env.FRONTEND_DIST_DIR) : null,
    path.resolve(process.cwd(), 'frontend/dist'),
    path.resolve(process.cwd(), '../frontend/dist'),
  ].filter((dir): dir is string => Boolean(dir));

  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

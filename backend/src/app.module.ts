import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { SessionGuard } from './auth/session.guard.js';
import { CategoriesModule } from './categories/categories.module.js';
import { ComplaintsModule } from './complaints/complaints.module.js';
import { validateEnv, type Env } from './config/env.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { ServiceLevelsModule } from './service-levels/service-levels.module.js';
import { SmsModule } from './sms/sms.module.js';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { WorkUnitsModule } from './work-units/work-units.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnv }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL'),
          // Reuse the caller's request id (e.g. from Nginx) or create one; it is returned to the client.
          genReqId: (req, res) => {
            const incoming = req.headers['x-request-id'];
            // Accept only short, safe ids so callers cannot inject content into logs.
            const id =
              typeof incoming === 'string' && /^[\w-]{1,100}$/.test(incoming)
                ? incoming
                : randomUUID();
            res.setHeader('X-Request-Id', id);
            return id;
          },
          redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
          autoLogging: { ignore: (req) => req.url?.startsWith('/api/health') ?? false },
          serializers: {
            // Kannel's callback carries its token, the sender's number and the message in the
            // query string: keep them out of the logs (tips are anonymous).
            req: (req: { url?: string; query?: unknown }) => {
              if (req.url?.startsWith('/api/sms/kannel/')) {
                req.url = req.url.split('?')[0];
                req.query = undefined;
              }
              return req;
            },
          },
          // Readable logs on a developer machine, JSON everywhere else.
          transport:
            config.get('NODE_ENV') === 'development'
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
        },
      }),
    }),
    // Default limit for every route: 100 requests per minute per client IP. Routes such as
    // complaint submission set stricter limits with @Throttle.
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        throttlers: [{ ttl: 60_000, limit: 100 }],
        skipIf: () => !config.get('RATE_LIMIT_ENABLED'),
      }),
    }),
    PrismaModule,
    AuditModule,
    HealthModule,
    AuthModule,
    UsersModule,
    CategoriesModule,
    ComplaintsModule,
    SmsModule,
    DashboardModule,
    ReportsModule,
    ServiceLevelsModule,
    NotificationsModule,
    WorkUnitsModule,
  ],
  // Order matters: rate limits apply before the session lookup, so floods never reach the database.
  // SessionGuard denies every route not marked @Public().
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
})
export class AppModule {}

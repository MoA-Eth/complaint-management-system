import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();

/** Environment variables the API needs. The app refuses to start if any are missing or invalid. */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ENV: z.enum(['dev', 'qa', 'stage', 'prod']).default('dev'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5010),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRATION: z.string().default('8h'),
  /** Number of reverse proxies in front of the API (1 behind Nginx). */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /** Swagger UI at /api/docs. Defaults to on everywhere except APP_ENV=prod. */
  SWAGGER_ENABLED: booleanString,
  /** Per-IP rate limits. Only the database integration tests turn this off. */
  RATE_LIMIT_ENABLED: booleanString.default(true),
  /** Staff are signed out after this long without activity (BRD section 14: session timeout). */
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(480).default(30),
  /** Staff sessions end after this long, however active. */
  SESSION_MAX_HOURS: z.coerce.number().int().min(1).max(24).default(12),
  /**
   * Send the session cookie only over HTTPS. Defaults to on everywhere except APP_ENV=dev, where
   * the local Docker stack runs over plain HTTP.
   */
  SESSION_COOKIE_SECURE: booleanString,
  /** Where evidence files sent with reports are stored. A private volume in Docker. */
  UPLOAD_DIR: z.string().min(1).default('uploads'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  APP_VERSION: z.string().default('0.1.0'),
});

export type Env = z.infer<typeof envSchema>;

/** Used by ConfigModule: validates process.env and reports every problem at once. */
export function validateEnv(raw: Record<string, unknown>): Env {
  // Fail safe: a production build without APP_ENV is treated as prod (API docs off).
  const input =
    raw.APP_ENV === undefined && raw.NODE_ENV === 'production' ? { ...raw, APP_ENV: 'prod' } : raw;
  const result = envSchema.safeParse(input);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return result.data;
}

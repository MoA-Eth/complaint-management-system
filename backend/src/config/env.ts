import { z } from 'zod';
import { FILE_TYPES, type FileType } from '../complaints/evidence-files.js';

const isFileType = (value: string): value is FileType => FILE_TYPES.some((type) => type === value);

const booleanString = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .optional();

/** An optional setting where an empty value means "not set". */
const optionalText = z
  .string()
  .optional()
  .transform((value) => value?.trim() || undefined);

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
   * Comma-separated staff emails whose sessions never time out: no idle or maximum limit; the
   * session is pushed a year ahead as they use it. Signing out, deactivation or a password reset
   * still ends it. Empty by default.
   */
  SESSION_NO_EXPIRY_EMAILS: z
    .string()
    .optional()
    .transform((value) =>
      (value ?? '')
        .split(',')
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean),
    ),
  /** Wrong passwords in a row before a staff account is locked (BRD section 14: lockout). */
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().min(3).max(20).default(5),
  /** How long a locked account stays locked. An administrator's password reset unlocks it. */
  LOGIN_LOCK_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  /** Shortest staff password, in characters. Never below 12 (OWASP). */
  PASSWORD_MIN_LENGTH: z.coerce.number().int().min(12).max(64).default(12),
  /**
   * Send the session cookie only over HTTPS. Defaults to on everywhere except APP_ENV=dev, where
   * the local Docker stack runs over plain HTTP.
   */
  SESSION_COOKIE_SECURE: booleanString,
  /** Where evidence files sent with reports are stored. A private volume in Docker. */
  UPLOAD_DIR: z.string().min(1).default('uploads'),
  /** Files per upload (US-005), 1-10. */
  UPLOAD_MAX_FILES: z.coerce.number().int().min(1).max(10).default(5),
  /** Largest file in MB, 1-50. Nginx allows 55 MB per request, so files × size should fit. */
  UPLOAD_MAX_FILE_MB: z.coerce.number().int().min(1).max(50).default(10),
  /** Accepted types, comma-separated, from: pdf, jpg, png, docx. */
  UPLOAD_FILE_TYPES: z
    .string()
    .default(FILE_TYPES.join(','))
    .transform((value, ctx) => {
      const named = [...new Set(value.split(',').map((t) => t.trim().toLowerCase()))].filter(
        Boolean,
      );
      const types = named.filter(isFileType);
      if (types.length === 0 || types.length < named.length) {
        ctx.addIssue({ code: 'custom', message: `Use some of: ${FILE_TYPES.join(', ')}` });
        return z.NEVER;
      }
      return types;
    }),
  /** ClamAV daemon that scans every uploaded file. Unset: files are not scanned (development). */
  CLAMAV_HOST: z
    .string()
    .optional()
    .transform((value) => value?.trim() || undefined),
  CLAMAV_PORT: z.coerce.number().int().min(1).max(65535).default(3310),
  /**
   * SMS intake: the operator's SMS centre (SMPP). SMS stays off unless the host, system ID,
   * password and short code are all set. The password belongs only in the server's .env.
   */
  SMPP_HOST: optionalText,
  SMPP_PORT: z.coerce.number().int().min(1).max(65535).default(2775),
  SMPP_SYSTEM_ID: optionalText,
  // Not trimmed: a password is taken exactly as written.
  SMPP_PASSWORD: z
    .string()
    .optional()
    .transform((value) => value || undefined),
  /** Sent at bind time if the operator asks for one; usually empty. */
  SMPP_SYSTEM_TYPE: z.string().default(''),
  /** The number people text; also the sender of replies. */
  SMS_SHORT_CODE: optionalText,
  /**
   * How the short code is numbered when the system texts first (case updates); replies copy the
   * incoming message. Ask the operator: often TON 0 / NPI 0, or TON 3 for network-specific codes.
   */
  SMS_SHORT_CODE_TON: z.coerce.number().int().min(0).max(6).default(0),
  SMS_SHORT_CODE_NPI: z.coerce.number().int().min(0).max(18).default(0),
  /** Messages a phone number may send in an hour before it is ignored. */
  SMS_MAX_PER_HOUR: z.coerce.number().int().min(1).max(100).default(10),
  /** Kannel HTTP interface used by the backend for outgoing SMS. */
  KANNEL_SENDSMS_URL: optionalText,
  KANNEL_USERNAME: optionalText,
  KANNEL_PASSWORD: z
    .string()
    .optional()
    .transform((value) => value || undefined),
  KANNEL_FROM: optionalText,
  /** Shared secret appended to Kannel's incoming callback URL. */
  KANNEL_CALLBACK_TOKEN: optionalText,
  /**
   * Email copies of staff notifications. Off unless SMTP_HOST and MAIL_FROM are set. Port 587 with
   * STARTTLS by default; SMTP_SECURE=true for port 465.
   */
  SMTP_HOST: optionalText,
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  SMTP_SECURE: booleanString.default(false),
  SMTP_USER: optionalText,
  SMTP_PASSWORD: z.string().optional(),
  /** The sender, e.g. "Complaints system <complaints@moa.gov.et>". */
  MAIL_FROM: optionalText,
  /** The address staff open the system at, for links in emails, e.g. https://ethicspoint.moa.gov.et */
  APP_URL: optionalText,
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

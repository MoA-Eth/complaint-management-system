import { validateEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/cms_db?schema=public',
  JWT_SECRET: 'x'.repeat(32),
};

describe('validateEnv', () => {
  it('applies defaults to a minimal valid environment', () => {
    expect(validateEnv(valid)).toMatchObject({
      NODE_ENV: 'development',
      APP_ENV: 'dev',
      PORT: 5010,
      TRUST_PROXY: 0,
      LOG_LEVEL: 'info',
    });
  });

  it('coerces numbers and booleans from strings', () => {
    const env = validateEnv({ ...valid, PORT: '6000', TRUST_PROXY: '1', SWAGGER_ENABLED: 'false' });
    expect(env).toMatchObject({ PORT: 6000, TRUST_PROXY: 1, SWAGGER_ENABLED: false });
  });

  it('treats a production build without APP_ENV as prod', () => {
    expect(validateEnv({ ...valid, NODE_ENV: 'production' }).APP_ENV).toBe('prod');
    expect(validateEnv({ ...valid, NODE_ENV: 'production', APP_ENV: 'stage' }).APP_ENV).toBe(
      'stage',
    );
  });

  it('lists every missing or invalid variable', () => {
    expect(() => validateEnv({ JWT_SECRET: 'short' })).toThrow(/DATABASE_URL[\s\S]*JWT_SECRET/);
  });

  it('rejects a non-PostgreSQL database URL', () => {
    expect(() => validateEnv({ ...valid, DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
  });
});

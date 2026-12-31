import { buildConfiguration } from './configuration';
import { validateEnv } from './env.schema';

const baseValidEnv = {
  NODE_ENV: 'development',
  PORT: '5050',
  API_PREFIX: 'api',
  FRONTEND_URL: 'http://localhost:3000',
  MONGODB_URI: 'mongodb+srv://user:pass@example.mongodb.net/souvenir',
  JWT_ACCESS_SECRET: 'test-access-secret-value-1234567890',
  JWT_REFRESH_SECRET: 'test-refresh-secret-value-1234567890',
  COOKIE_SECRET: 'test-cookie-secret-value-1234567890',
  CORS_ORIGINS: 'http://localhost:3000',
};

describe('validateEnv & buildConfiguration', () => {
  it('parses valid environment configuration with typed coercion', () => {
    const parsed = validateEnv({
      ...baseValidEnv,
      EMAIL_PROVIDER_ENABLED: 'true',
      TRUST_PROXY: 'false',
    });
    const config = buildConfiguration(parsed);

    expect(typeof config.app.port).toBe('number');
    expect(config.app.port).toBe(5050);
    expect(config.app.nodeEnv).toBe('development');
    expect(config.auth.cookieSecure).toBe(false);
    expect(config.email.enabled).toBe(true);
    expect(config.security.trustProxy).toBe(false);
    expect(config.security.rateLimitMax).toBe(100);
    expect(config.security.corsOrigins).toEqual(['http://localhost:3000']);
  });

  it('fails clearly when required variables are missing without leaking values', () => {
    const secretSentinel = 'super-sensitive-do-not-print-987654';
    const invalid = {
      ...baseValidEnv,
      MONGODB_URI: undefined,
      JWT_ACCESS_SECRET: secretSentinel,
    };

    let thrownMessage = '';
    try {
      validateEnv(invalid);
    } catch (error) {
      thrownMessage = error instanceof Error ? error.message : String(error);
    }

    expect(thrownMessage).toContain('MONGODB_URI');
    expect(thrownMessage).not.toContain(secretSentinel);
  });

  it('rejects invalid port numbers', () => {
    expect(() => validateEnv({ ...baseValidEnv, PORT: '70000' })).toThrow(/PORT/);
    expect(() => validateEnv({ ...baseValidEnv, PORT: 'not-a-number' })).toThrow(/PORT/);
  });

  it('rejects invalid URLs and non-http CORS origins', () => {
    expect(() => validateEnv({ ...baseValidEnv, FRONTEND_URL: 'ftp://example.com' })).toThrow(
      /FRONTEND_URL/,
    );
    expect(() => validateEnv({ ...baseValidEnv, CORS_ORIGINS: 'not-a-valid-url' })).toThrow(
      /CORS_ORIGINS/,
    );
  });

  it('rejects invalid boolean strings', () => {
    expect(() => validateEnv({ ...baseValidEnv, COOKIE_SECURE: 'yes' })).toThrow(/COOKIE_SECURE/);
    expect(() => validateEnv({ ...baseValidEnv, EMAIL_PROVIDER_ENABLED: '1' })).toThrow(
      /EMAIL_PROVIDER_ENABLED/,
    );
  });

  it('rejects invalid MONGODB_URI protocol', () => {
    expect(() =>
      validateEnv({
        ...baseValidEnv,
        MONGODB_URI: 'postgres://localhost:5432/db',
      }),
    ).toThrow(/MONGODB_URI/);
  });

  it('rejects placeholder secrets and wildcard CORS in production', () => {
    expect(() =>
      validateEnv({
        ...baseValidEnv,
        NODE_ENV: 'production',
        COOKIE_SECRET: 'REPLACE_WITH_STRONG_RANDOM_SECRET',
      }),
    ).toThrow(/COOKIE_SECRET/);

    expect(() =>
      validateEnv({
        ...baseValidEnv,
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'replace-with-something-else-1234567890',
      }),
    ).toThrow(/JWT_ACCESS_SECRET/);

    expect(() =>
      validateEnv({
        ...baseValidEnv,
        NODE_ENV: 'production',
        CORS_ORIGINS: '*',
      }),
    ).toThrow(/CORS_ORIGINS/);
  });

  it('requires COOKIE_SECURE=true when COOKIE_SAME_SITE=none in production', () => {
    expect(() =>
      validateEnv({
        ...baseValidEnv,
        NODE_ENV: 'production',
        COOKIE_SAME_SITE: 'none',
        COOKIE_SECURE: 'false',
      }),
    ).toThrow(/COOKIE_SECURE/);
  });

  it('normalizes trailing slashes in CORS_ORIGINS', () => {
    const config = buildConfiguration(
      validateEnv({
        ...baseValidEnv,
        CORS_ORIGINS: 'http://localhost:3000/, https://app.example.com/path',
      }),
    );

    expect(config.security.corsOrigins).toEqual([
      'http://localhost:3000',
      'https://app.example.com',
    ]);
  });

  it('accepts CORS_ORIGIN (singular) as a fallback alias for comma-separated URLs', () => {
    const { CORS_ORIGINS: _omitted, ...envWithoutPlural } = baseValidEnv;
    const config = buildConfiguration(
      validateEnv({
        ...envWithoutPlural,
        CORS_ORIGIN: 'http://localhost:3000/, https://souvenir.vercel.app/',
      }),
    );

    expect(config.security.corsOrigins).toEqual([
      'http://localhost:3000',
      'https://souvenir.vercel.app',
    ]);
  });
});

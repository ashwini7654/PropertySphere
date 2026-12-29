import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: isProd
    ? z.string().min(1, 'DATABASE_URL is required in production')
    : z.string().default('postgresql://postgres:postgres@localhost:5432/propertysphere'),
  JWT_ACCESS_SECRET: isProd
    ? z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars in production')
    : z.string().default('dev_access_secret_change_me'),
  JWT_REFRESH_SECRET: isProd
    ? z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars in production')
    : z.string().default('dev_refresh_secret_change_me'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(7),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((val) => val === 'true' || (val === undefined && isProd)),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return parsed.data;
}

export const env: AppEnv = loadEnv();

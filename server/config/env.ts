import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_URL: z.string().default('http://localhost:3000'),
  CORS_ORIGIN: z.string().default(''),
  AVIATION_PROVIDER: z
    .enum(['demo', 'opensky', 'aviationstack', 'flightaware'])
    .default('demo'),
  OPENSKY_USERNAME: z.string().optional().default(''),
  OPENSKY_PASSWORD: z.string().optional().default(''),
  AVIATIONSTACK_API_KEY: z.string().optional().default(''),
  FLIGHTAWARE_API_KEY: z.string().optional().default(''),
  DATABASE_URL: z.string().optional().default(''),
  REDIS_URL: z.string().optional().default(''),
  SESSION_SECRET: z.string().optional().default(''),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cachedEnv: ServerEnv | null = null;

export function getEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(
      `Invalid environment configuration: ${parsed.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join(', ')}`
    );
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}

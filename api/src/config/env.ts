import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgres://hemohub:hemohub_dev_password@127.0.0.1:5433/hemohub'),
  JWT_SECRET: z.string().min(16).default('hemohub-local-dev-jwt-secret-change-in-production-32bytes'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  OTP_MODE: z.enum(['demo', 'twilio']).default('demo'),
  TWILIO_ACCOUNT_SID: z.string().optional().default(''),
  TWILIO_AUTH_TOKEN: z.string().optional().default(''),
  TWILIO_FROM_NUMBER: z.string().optional().default(''),
  PUBLIC_APP_URL: z.string().default('http://localhost:3000'),
  /** Seconds a wave waits for donors before widening (NORMAL requests wait twice as long). */
  WAVE_INTERVAL_SECONDS: z.coerce.number().int().min(10).default(180),
  CORS_ORIGIN: z.string().default('http://localhost:3000,http://localhost:5174'),
});

export const env = EnvSchema.parse(process.env);

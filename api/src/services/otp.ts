import crypto from 'crypto';
import { env } from '../config/env';
import { query } from '../db/pool';
import { dispatchNotification } from './notifications';

const OTP_TTL_MINUTES = 10;
const MAX_OTP_ATTEMPTS = 5;

function hashOtp(phone: string, code: string): string {
  return crypto.createHmac('sha256', env.JWT_SECRET).update(`${phone}|${code}`).digest('hex');
}

function generateSixDigitCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

async function sendTwilioSms(to: string, body: string): Promise<boolean> {
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM_NUMBER) {
    return false;
  }
  const url = `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`;
  const auth = Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64');
  const form = new URLSearchParams({ To: to, From: env.TWILIO_FROM_NUMBER, Body: body });
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
  });
  return res.ok;
}

export async function requestOtpChallenge(phone: string): Promise<{
  challengeId: string;
  expiresAt: string;
  channel: 'demo' | 'twilio';
  devOtp?: string;
}> {
  const code = generateSixDigitCode();
  const codeHash = hashOtp(phone, code);
  const expiresAt = new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000).toISOString();

  let channel: 'demo' | 'twilio' = 'demo';
  if (env.OTP_MODE === 'twilio') {
    const sent = await sendTwilioSms(phone, `Your Hemohub verification code is ${code}. Valid for ${OTP_TTL_MINUTES} minutes.`);
    if (sent) channel = 'twilio';
  }

  const res = await query<{ id: string; expires_at: string }>(
    `INSERT INTO otp_challenges (phone, code_hash, channel, expires_at)
     VALUES ($1, $2, $3, $4)
     RETURNING id, expires_at`,
    [phone, codeHash, channel, expiresAt],
  );

  // Record simulated SMS so it is visible in the simulator drawer for demo convenience
  const existingUser = await query<{ id: string }>('SELECT id FROM users WHERE phone = $1', [phone]);
  await dispatchNotification({
    userId: existingUser.rows[0]?.id ?? null,
    recipientPhone: phone,
    channels: ['SMS_SIM'],
    kind: 'OTP_LOGIN',
    title: `Hemohub OTP for ${phone}`,
    body: `Your 6-digit verification code is ${code}. Valid for ${OTP_TTL_MINUTES} minutes.`,
    metadata: { code, channel },
  });

  if (channel === 'demo') {
    console.log(`[otp] demo code for ${phone}: ${code}`);
  }

  return {
    challengeId: res.rows[0].id,
    expiresAt: res.rows[0].expires_at,
    channel,
    ...(channel === 'demo' ? { devOtp: code } : {}),
  };
}

export async function verifyOtpChallenge(phone: string, code: string): Promise<void> {
  const res = await query<{
    id: string;
    code_hash: string;
    attempts: number;
    expires_at: string;
    consumed_at: string | null;
  }>(
    `SELECT id, code_hash, attempts, expires_at, consumed_at
     FROM otp_challenges
     WHERE phone = $1 AND consumed_at IS NULL
     ORDER BY created_at DESC
     LIMIT 1`,
    [phone],
  );

  const challenge = res.rows[0];
  if (!challenge) {
    throw new Error('No active OTP found. Please request a new code.');
  }
  if (new Date(challenge.expires_at).getTime() <= Date.now()) {
    throw new Error('OTP has expired. Please request a new code.');
  }
  if (challenge.attempts >= MAX_OTP_ATTEMPTS) {
    throw new Error('Too many failed OTP attempts. Please request a new code.');
  }

  const expectedHash = hashOtp(phone, code.trim());
  const valid = crypto.timingSafeEqual(Buffer.from(expectedHash), Buffer.from(challenge.code_hash));

  if (!valid) {
    await query('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = $1', [challenge.id]);
    throw new Error('Invalid OTP code. Please double-check and try again.');
  }

  await query('UPDATE otp_challenges SET consumed_at = NOW() WHERE id = $1', [challenge.id]);
}

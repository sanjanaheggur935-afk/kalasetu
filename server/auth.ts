import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import nodemailer from 'nodemailer';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import { ADMIN_EMAIL, db, mapUserRow, newId } from './db.ts';
import type { UserAccount } from '../src/types.ts';

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
export const adminAuth = getAuth(adminApp);

export const CUSTOMER_COOKIE = 'kalasetu_cust_sess';
export const ARTISAN_COOKIE = 'kalasetu_art_sess';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) result[k] = decodeURIComponent(v);
  }
  return result;
}

export function createSessionCookie(res: Response, userId: string, role: 'customer' | 'artisan'): void {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_MS);

  db.prepare(`
    INSERT INTO sessions (token_hash, user_id, role, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(tokenHash, userId, role, expires.toISOString(), now.toISOString());

  const cookieName = role === 'customer' ? CUSTOMER_COOKIE : ARTISAN_COOKIE;
  const isHttps = Boolean(process.env.APP_URL && process.env.APP_URL.startsWith('https://'));
  const sameSitePart = isHttps ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax';
  res.append(
    'Set-Cookie',
    `${cookieName}=${encodeURIComponent(rawToken)}; Path=/; HttpOnly; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}; ${sameSitePart}`
  );
}

export function clearSessionCookie(req: Request, res: Response, role: 'customer' | 'artisan'): void {
  const cookies = parseCookies(req);
  const cookieName = role === 'customer' ? CUSTOMER_COOKIE : ARTISAN_COOKIE;
  const rawToken = cookies[cookieName];
  if (rawToken) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(rawToken));
  }
  const isHttps = Boolean(process.env.APP_URL && process.env.APP_URL.startsWith('https://'));
  const sameSitePart = isHttps ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax';
  res.append('Set-Cookie', `${cookieName}=; Path=/; HttpOnly; Max-Age=0; ${sameSitePart}`);
}

export function getUserForRoleFromRequest(req: Request, role: 'customer' | 'artisan'): UserAccount | null {
  const cookies = parseCookies(req);
  const cookieName = role === 'customer' ? CUSTOMER_COOKIE : ARTISAN_COOKIE;
  const rawToken = cookies[cookieName];
  if (!rawToken) return null;

  const row = db
    .prepare(`
      SELECT u.*, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.role = ?
    `)
    .get(sha256(rawToken), role) as (Record<string, unknown> & { expires_at: string }) | undefined;

  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(rawToken));
    return null;
  }
  return mapUserRow(row);
}

export interface AuthedRequest extends Request {
  customerUser?: UserAccount | null;
  artisanUser?: UserAccount | null;
}

export function attachSessions(req: AuthedRequest, _res: Response, next: NextFunction): void {
  req.customerUser = getUserForRoleFromRequest(req, 'customer');
  req.artisanUser = getUserForRoleFromRequest(req, 'artisan');
  next();
}

export function verifyCsrfHeader(req: Request, res: Response, next: NextFunction): void {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    next();
    return;
  }
  const customHeader = req.headers['x-requested-with'];
  if (customHeader === 'KalaSetu') {
    next();
    return;
  }
  const origin = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through to 403
    }
  }
  res.status(403).json({ error: 'Request verification failed. Please reload and try again.' });
}

export function requireCustomer(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.customerUser) {
    res.status(401).json({ error: 'Please sign in as a Customer to continue.' });
    return;
  }
  next();
}

export function requireArtisan(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.artisanUser) {
    res.status(401).json({ error: 'Please sign in as an Artisan to continue.' });
    return;
  }
  next();
}

export function requireAnySignedIn(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.customerUser && !req.artisanUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const isCustAdmin = req.customerUser?.email.toLowerCase() === ADMIN_EMAIL;
  const isArtAdmin = req.artisanUser?.email.toLowerCase() === ADMIN_EMAIL;
  if (!isCustAdmin && !isArtAdmin) {
    res.status(403).json({ error: 'Curatorial Governance Console access is restricted to authorized administrators.' });
    return;
  }
  next();
}

export function ensureArtisanProfileForUser(user: UserAccount, studioDetails?: Partial<{
  studioName: string;
  location: string;
  state: string;
  specialization: string;
}>): string {
  const existing = db.prepare('SELECT id FROM artisans WHERE user_id = ?').get(user.id) as { id: string } | undefined;
  if (existing) return existing.id;

  const id = newId('art');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO artisans (
      id, user_id, studio_name, owner_name, email, phone, location, state,
      specialization, bio, family_heritage, experience_years, monthly_capacity,
      portrait_url, verified, readiness_progress_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
  `).run(
    id,
    user.id,
    studioDetails?.studioName?.trim() || `${user.name} Craft Studio`,
    user.name,
    user.email,
    user.phone || '',
    studioDetails?.location?.trim() || 'Bengaluru',
    studioDetails?.state?.trim() || 'Karnataka',
    studioDetails?.specialization?.trim() || 'Traditional Indian Handicrafts',
    'Independent master craft workshop preserving regional handmade traditions.',
    'Multi-generational workshop heritage rooted in natural regional materials.',
    10,
    25,
    '/src/assets/images/heritage_artisan_portrait_1797434443131.jpg',
    JSON.stringify({ completedStepIds: [], notes: '' }),
    now,
    now
  );
  return id;
}

export async function sendOtpResetEmail(params: {
  toEmail: string;
  otp: string;
  role: 'customer' | 'artisan';
}): Promise<{ delivered: boolean; provider: string; error?: string }> {
  const subject = `KalaSetu ${params.role === 'artisan' ? 'Artisan Studio' : 'Collector'} Password Reset Code`;
  const html = `
    <div style="font-family: Georgia, serif; background:#F7F2E9; color:#242421; padding:32px; border:1px solid #B99A62;">
      <h1 style="margin:0 0 8px; color:#4A251B;">Kala<span style="color:#B99A62;">Setu</span></h1>
      <p style="font-family:sans-serif; font-size:14px; color:#5C2B20;">Where Indian Heritage Finds Its Home</p>
      <hr style="border:none; border-top:1px solid rgba(36,36,33,0.15); margin:20px 0;" />
      <p style="font-family:sans-serif; font-size:15px;">Use this 6-digit verification code to reset your ${params.role} account password (expires in 15 minutes):</p>
      <div style="font-family:monospace; font-size:28px; letter-spacing:8px; background:#FBF8F2; border:1px solid #B99A62; padding:16px 24px; display:inline-block; margin:12px 0; color:#183C32; font-weight:bold;">
        ${params.otp}
      </div>
      <p style="font-family:sans-serif; font-size:12px; color:#5C2B20;">If you did not request this reset, you can safely ignore this message.</p>
    </div>
  `;

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: Number(process.env.SMTP_PORT || 587) === 465,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
      await transporter.sendMail({
        from: process.env.RESEND_FROM || process.env.SMTP_USER,
        to: params.toEmail,
        subject,
        html,
      });
      return { delivered: true, provider: 'smtp' };
    } catch (err) {
      console.error('SMTP delivery failed, attempting Resend fallback:', err);
    }
  }

  if (process.env.RESEND_API_KEY) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM || 'KalaSetu <onboarding@resend.dev>',
          to: [params.toEmail],
          subject,
          html,
        }),
      });
      if (resp.ok) {
        return { delivered: true, provider: 'resend' };
      }
      const errText = await resp.text();
      return { delivered: false, provider: 'resend', error: errText };
    } catch (err) {
      return { delivered: false, provider: 'resend', error: err instanceof Error ? err.message : 'Resend error' };
    }
  }

  return {
    delivered: false,
    provider: 'none',
    error: 'Email delivery transport (SMTP or Resend) is not configured in Secrets.',
  };
}

import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  ADMIN_EMAIL,
  db,
  mapAccessRequestRow,
  mapArtisanRow,
  mapAssessmentRow,
  mapBulkRow,
  mapChatRow,
  mapMaterialRequestRow,
  mapOrderRow,
  mapProductRow,
  mapRawMaterialRow,
  mapReviewRow,
  mapUserRow,
  newId,
  safeJsonParse,
} from './server/db.ts';
import {
  adminAuth,
  attachSessions,
  clearSessionCookie,
  createSessionCookie,
  ensureArtisanProfileForUser,
  hashPassword,
  requireAdmin,
  requireAnySignedIn,
  requireArtisan,
  requireCustomer,
  sendOtpResetEmail,
  sha256,
  verifyCsrfHeader,
  verifyPassword,
  type AuthedRequest,
} from './server/auth.ts';
import {
  analyzeCraftPhotoForCatalog,
  checkAiRateLimit,
  generateArtisanSalesInsights,
  runAiCraftDiscoveryMatch,
  runAiSmartSearch,
  runCraftConciergeAssistant,
} from './server/ai.ts';
import {
  calculateBulkQuoteTotals,
  calculateDeliveryFee,
  canCustomerCancelOrder,
  canCustomerRequestAfterSales,
  generateAccessionCode,
  validatePasswordStrength,
} from './src/utils/craftLogic.ts';
import type { OrderItem, OrderStage, Product, ProductEditEntry } from './src/types.ts';

const app = express();

app.use((req, res, next) => {
  const requestOrigin = String(req.headers.origin || '');
  const configuredOrigins = String(process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const allowedOrigins = new Set([
    'https://kalasetu-1.web.app',
    'https://kalasetu-five.vercel.app',
    ...configuredOrigins,
  ]);
  if (process.env.APP_URL?.startsWith('http')) {
    allowedOrigins.add(process.env.APP_URL.replace(/\/$/, ''));
  }

  if (requestOrigin && allowedOrigins.has(requestOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', requestOrigin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }
  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET, POST, PUT, PATCH, DELETE, OPTIONS'
  );
 res.setHeader(
  'Access-Control-Allow-Headers',
  'Content-Type, Authorization, X-Requested-With, X-CSRF-Token, X-Idempotency-Key'
);
  res.setHeader('Vary', 'Origin');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

app.set('trust proxy', 1);
app.use(express.json({ limit: '8mb' }));
app.use(attachSessions);
app.use('/api', verifyCsrfHeader);

function getClientIp(req: express.Request): string {
  return String(req.headers['x-forwarded-for'] || req.ip || 'unknown').split(',')[0].trim();
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'KalaSetu', timestamp: new Date().toISOString() });
});

// ---------------------------------------------------------------------------
// Authentication (Dual Independent Customer & Artisan Sessions)
// ---------------------------------------------------------------------------
app.get('/api/auth/sessions', (req: AuthedRequest, res) => {
  const artisanProfile = req.artisanUser
    ? db.prepare('SELECT * FROM artisans WHERE user_id = ?').get(req.artisanUser.id)
    : null;
  res.json({
    customer: req.customerUser || null,
    artisan: req.artisanUser || null,
    artisanProfile: artisanProfile ? mapArtisanRow(artisanProfile as Record<string, unknown>) : null,
  });
});

app.get('/api/auth/me', (req: AuthedRequest, res) => {
  const roleParam = req.query.role === 'artisan' ? 'artisan' : 'customer';
  const user = roleParam === 'artisan' ? req.artisanUser : req.customerUser;
  if (!user) {
    res.status(401).json({ error: 'Not authenticated' });
    return;
  }
  const artisanProfile =
    roleParam === 'artisan'
      ? db.prepare('SELECT * FROM artisans WHERE user_id = ?').get(user.id)
      : null;
  res.json({
    user,
    artisanProfile: artisanProfile ? mapArtisanRow(artisanProfile as Record<string, unknown>) : null,
  });
});

app.post('/api/auth/email', (req: AuthedRequest, res) => {
  try {
    const { mode, role, email, password, name, studioName, location, state, specialization } = req.body || {};
    const targetRole: 'customer' | 'artisan' = role === 'artisan' ? 'artisan' : 'customer';
    const cleanEmail = String(email || '').trim().toLowerCase();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    if (mode === 'register') {
      const cleanName = String(name || '').trim();
      if (cleanName.length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters.' });
        return;
      }
      const pwCheck = validatePasswordStrength(String(password || ''));
      if (!pwCheck.valid) {
        res.status(400).json({ error: pwCheck.message });
        return;
      }

      const existing = db
        .prepare('SELECT id FROM users WHERE email = ? AND role = ?')
        .get(cleanEmail, targetRole);
      if (existing) {
        res.status(409).json({
          error: `A ${targetRole} account with this email already exists. Please sign in instead.`,
        });
        return;
      }

      const now = new Date().toISOString();
      const userId = newId(targetRole === 'artisan' ? 'usr_art' : 'usr_cust');
      const pwHash = hashPassword(String(password));

      db.prepare(`
        INSERT INTO users (id, email, role, name, password_hash, preferred_lang, phone, saved_addresses_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'en', '', '[]', ?, ?)
      `).run(userId, cleanEmail, targetRole, cleanName, pwHash, now, now);

      const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
      const user = mapUserRow(userRow);

      let artisanProfile = null;
      if (targetRole === 'artisan') {
        const artisanId = ensureArtisanProfileForUser(user, { studioName, location, state, specialization });
        const artRow = db.prepare('SELECT * FROM artisans WHERE id = ?').get(artisanId) as Record<string, unknown>;
        artisanProfile = mapArtisanRow(artRow);
      }

      createSessionCookie(res, user.id, targetRole);
      res.status(201).json({ user, artisanProfile });
      return;
    }

    // Login mode
    const userRow = db
      .prepare('SELECT * FROM users WHERE email = ? AND role = ?')
      .get(cleanEmail, targetRole) as Record<string, unknown> | undefined;

    if (!userRow || !verifyPassword(String(password || ''), String(userRow.password_hash || ''))) {
      res.status(401).json({ error: 'Invalid email or password for this portal.' });
      return;
    }

    const user = mapUserRow(userRow);
    let artisanProfile = null;
    if (targetRole === 'artisan') {
      const artisanId = ensureArtisanProfileForUser(user);
      const artRow = db.prepare('SELECT * FROM artisans WHERE id = ?').get(artisanId) as Record<string, unknown>;
      artisanProfile = mapArtisanRow(artRow);
    }

    createSessionCookie(res, user.id, targetRole);
    res.json({ user, artisanProfile });
  } catch (error) {
    console.error('Auth error:', error);
    res.status(500).json({ error: 'Authentication failed. Please try again.' });
  }
});

app.post('/api/auth/firebase-sync', async (req: AuthedRequest, res) => {
  try {
    const { idToken, role } = req.body || {};
    const targetRole: 'customer' | 'artisan' = role === 'artisan' ? 'artisan' : 'customer';
    if (!idToken || typeof idToken !== 'string') {
      res.status(400).json({ error: 'Missing Firebase ID token.' });
      return;
    }

    const decoded = await adminAuth.verifyIdToken(idToken);
    const cleanEmail = String(decoded.email || '').trim().toLowerCase();
    if (!cleanEmail) {
      res.status(400).json({ error: 'Verified email is required from Google Sign-In.' });
      return;
    }

    const now = new Date().toISOString();
    let userRow = db
      .prepare('SELECT * FROM users WHERE email = ? AND role = ?')
      .get(cleanEmail, targetRole) as Record<string, unknown> | undefined;

    if (!userRow) {
      const userId = newId(targetRole === 'artisan' ? 'usr_art' : 'usr_cust');
      const displayName = String(decoded.name || cleanEmail.split('@')[0] || 'KalaSetu Member').trim();
      db.prepare(`
        INSERT INTO users (id, email, role, name, firebase_uid, preferred_lang, phone, saved_addresses_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, 'en', '', '[]', ?, ?)
      `).run(userId, cleanEmail, targetRole, displayName, decoded.uid, now, now);
      userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as Record<string, unknown>;
    } else {
      db.prepare('UPDATE users SET firebase_uid = ?, updated_at = ? WHERE id = ?').run(
        decoded.uid,
        now,
        String(userRow.id)
      );
      userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(String(userRow.id)) as Record<string, unknown>;
    }

    const user = mapUserRow(userRow);
    let artisanProfile = null;
    if (targetRole === 'artisan') {
      const artisanId = ensureArtisanProfileForUser(user);
      const artRow = db.prepare('SELECT * FROM artisans WHERE id = ?').get(artisanId) as Record<string, unknown>;
      artisanProfile = mapArtisanRow(artRow);
    }

    createSessionCookie(res, user.id, targetRole);
    res.json({ user, artisanProfile });
  } catch (error) {
    console.error('Firebase sync error:', error);
    res.status(401).json({ error: 'Could not verify Google Sign-In session.' });
  }
});

app.post('/api/auth/logout', (req: AuthedRequest, res) => {
  const role = req.body?.role;
  if (role === 'customer' || role === 'all') {
    clearSessionCookie(req, res, 'customer');
  }
  if (role === 'artisan' || role === 'all') {
    clearSessionCookie(req, res, 'artisan');
  }
  res.json({ ok: true });
});

app.patch('/api/auth/profile', requireAnySignedIn, (req: AuthedRequest, res) => {
  const role: 'customer' | 'artisan' = req.body?.role === 'artisan' ? 'artisan' : 'customer';
  const activeUser = role === 'artisan' ? req.artisanUser : req.customerUser;
  if (!activeUser) {
    res.status(401).json({ error: `Please sign in as ${role} to update profile.` });
    return;
  }

  const { name, phone, preferredLang, savedAddresses, background, interests, craftGoals } = req.body || {};
  const nextName = typeof name === 'string' && name.trim().length >= 2 ? name.trim().slice(0, 120) : activeUser.name;
  const nextPhone = typeof phone === 'string' ? phone.trim().slice(0, 30) : activeUser.phone;
  const nextLang = ['en', 'kn', 'hi'].includes(preferredLang) ? preferredLang : activeUser.preferredLang;
  const nextAddresses = Array.isArray(savedAddresses) ? savedAddresses.slice(0, 20) : activeUser.savedAddresses;
  const nextBackground = typeof background === 'string' ? background.trim().slice(0, 400) : activeUser.background || '';
  const nextInterests = Array.isArray(interests)
    ? interests.map((x) => String(x)).slice(0, 20)
    : activeUser.interests || [];
  const nextGoals = typeof craftGoals === 'string' ? craftGoals.trim().slice(0, 500) : activeUser.craftGoals || '';

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE users
    SET name = ?, phone = ?, preferred_lang = ?, saved_addresses_json = ?, background = ?, interests_json = ?, craft_goals = ?, updated_at = ?
    WHERE id = ?
  `).run(
    nextName,
    nextPhone,
    nextLang,
    JSON.stringify(nextAddresses),
    nextBackground,
    JSON.stringify(nextInterests),
    nextGoals,
    now,
    activeUser.id
  );

  const updated = mapUserRow(
    db.prepare('SELECT * FROM users WHERE id = ?').get(activeUser.id) as Record<string, unknown>
  );
  res.json({ user: updated });
});

app.post('/api/auth/change-password', requireAnySignedIn, (req: AuthedRequest, res) => {
  const role: 'customer' | 'artisan' = req.body?.role === 'artisan' ? 'artisan' : 'customer';
  const activeUser = role === 'artisan' ? req.artisanUser : req.customerUser;
  if (!activeUser) {
    res.status(401).json({ error: 'Active session required.' });
    return;
  }
  const { currentPassword, newPassword } = req.body || {};
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(activeUser.id) as {
    password_hash: string | null;
  };
  if (row?.password_hash && !verifyPassword(String(currentPassword || ''), row.password_hash)) {
    res.status(400).json({ error: 'Current password is incorrect.' });
    return;
  }
  const pwCheck = validatePasswordStrength(String(newPassword || ''));
  if (!pwCheck.valid) {
    res.status(400).json({ error: pwCheck.message });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    hashPassword(String(newPassword)),
    new Date().toISOString(),
    activeUser.id
  );
  res.json({ ok: true });
});

app.post('/api/auth/forgot-password', async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const role: 'customer' | 'artisan' = req.body?.role === 'artisan' ? 'artisan' : 'customer';
    if (!cleanEmail) {
      res.status(400).json({ error: 'Please provide your registered email address.' });
      return;
    }

    const userRow = db
      .prepare('SELECT id FROM users WHERE email = ? AND role = ?')
      .get(cleanEmail, role);
    if (!userRow) {
      res.status(404).json({ error: `No ${role} account found for ${cleanEmail}.` });
      return;
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const now = new Date();
    const expires = new Date(now.getTime() + 15 * 60 * 1000);
    db.prepare(`
      INSERT INTO password_reset_otps (id, email, role, otp_hash, expires_at, used, created_at)
      VALUES (?, ?, ?, ?, ?, 0, ?)
    `).run(newId('otp'), cleanEmail, role, sha256(otp), expires.toISOString(), now.toISOString());

    const mailRes = await sendOtpResetEmail({ toEmail: cleanEmail, otp, role });
    if (!mailRes.delivered) {
      res.status(503).json({
        error: mailRes.error || 'Email delivery service is not configured. Please use Google Sign-In or configure SMTP/Resend secrets.',
      });
      return;
    }
    res.json({ ok: true, message: 'A 6-digit reset code has been sent to your email.' });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

app.post('/api/auth/reset-password', (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  const role: 'customer' | 'artisan' = req.body?.role === 'artisan' ? 'artisan' : 'customer';
  const otp = String(req.body?.otp || '').trim();
  const newPassword = String(req.body?.newPassword || '');

  const pwCheck = validatePasswordStrength(newPassword);
  if (!pwCheck.valid) {
    res.status(400).json({ error: pwCheck.message });
    return;
  }

  const otpRow = db
    .prepare(`
      SELECT * FROM password_reset_otps
      WHERE email = ? AND role = ? AND used = 0
      ORDER BY created_at DESC LIMIT 1
    `)
    .get(cleanEmail, role) as Record<string, unknown> | undefined;

  if (!otpRow || otpRow.otp_hash !== sha256(otp)) {
    res.status(400).json({ error: 'Invalid 6-digit verification code.' });
    return;
  }
  if (new Date(String(otpRow.expires_at)).getTime() < Date.now()) {
    res.status(400).json({ error: 'This verification code has expired. Please request a new code.' });
    return;
  }

  db.prepare('UPDATE password_reset_otps SET used = 1 WHERE id = ?').run(String(otpRow.id));
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE email = ? AND role = ?').run(
    hashPassword(newPassword),
    new Date().toISOString(),
    cleanEmail,
    role
  );
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Store: Artisans & Studio Profiles
// ---------------------------------------------------------------------------
app.get('/api/store/artisans', (_req, res) => {
  const rows = db.prepare('SELECT * FROM artisans ORDER BY verified DESC, created_at DESC').all();
  res.json({ artisans: rows.map((r) => mapArtisanRow(r as Record<string, unknown>)) });
});

app.patch('/api/store/artisans/me', requireArtisan, (req: AuthedRequest, res) => {
  const user = req.artisanUser!;
  const artisanId = ensureArtisanProfileForUser(user);
  const current = mapArtisanRow(
    db.prepare('SELECT * FROM artisans WHERE id = ?').get(artisanId) as Record<string, unknown>
  );

  const b = req.body || {};
  const studioName = typeof b.studioName === 'string' && b.studioName.trim().length >= 2 ? b.studioName.trim().slice(0, 140) : current.studioName;
  const ownerName = typeof b.ownerName === 'string' && b.ownerName.trim().length >= 2 ? b.ownerName.trim().slice(0, 120) : current.ownerName;
  const phone = typeof b.phone === 'string' ? b.phone.trim().slice(0, 30) : current.phone;
  const location = typeof b.location === 'string' ? b.location.trim().slice(0, 140) : current.location;
  const state = typeof b.state === 'string' && b.state.trim().length >= 2 ? b.state.trim().slice(0, 80) : current.state;
  const specialization = typeof b.specialization === 'string' ? b.specialization.trim().slice(0, 120) : current.specialization;
  const bio = typeof b.bio === 'string' ? b.bio.trim().slice(0, 2000) : current.bio;
  const familyHeritage = typeof b.familyHeritage === 'string' ? b.familyHeritage.trim().slice(0, 1000) : current.familyHeritage;
  const experienceYears = Number.isFinite(Number(b.experienceYears)) ? Math.max(0, Math.min(120, Number(b.experienceYears))) : current.experienceYears;
  const monthlyCapacity = Number.isFinite(Number(b.monthlyCapacity)) ? Math.max(1, Math.min(100000, Number(b.monthlyCapacity))) : current.monthlyCapacity;
  const portraitUrl = typeof b.portraitUrl === 'string' ? b.portraitUrl.trim().slice(0, 200000) : current.portraitUrl;
  const readinessProgress = b.readinessProgress && typeof b.readinessProgress === 'object'
    ? b.readinessProgress
    : current.readinessProgress;

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE artisans
    SET studio_name = ?, owner_name = ?, phone = ?, location = ?, state = ?, specialization = ?,
        bio = ?, family_heritage = ?, experience_years = ?, monthly_capacity = ?, portrait_url = ?,
        readiness_progress_json = ?, updated_at = ?
    WHERE id = ?
  `).run(
    studioName,
    ownerName,
    phone,
    location,
    state,
    specialization,
    bio,
    familyHeritage,
    experienceYears,
    monthlyCapacity,
    portraitUrl,
    JSON.stringify(readinessProgress),
    now,
    artisanId
  );

  // Sync artisan display name on active products
  db.prepare('UPDATE products SET artisan_name = ?, artisan_location = ? WHERE artisan_id = ?').run(
    studioName,
    `${location}, ${state}`,
    artisanId
  );

  const updated = mapArtisanRow(
    db.prepare('SELECT * FROM artisans WHERE id = ?').get(artisanId) as Record<string, unknown>
  );
  res.json({ artisan: updated });
});

// ---------------------------------------------------------------------------
// Store: Products (Zero Fake Catalog; Live Artisan Creations + Immutable Edit History)
// ---------------------------------------------------------------------------
app.get('/api/store/products', (req: AuthedRequest, res) => {
  const mine = req.query.mine === '1' && req.artisanUser;
  const all = req.query.all === '1' && (req.customerUser?.email.toLowerCase() === ADMIN_EMAIL || req.artisanUser?.email.toLowerCase() === ADMIN_EMAIL);

  if (all) {
    const rows = db.prepare('SELECT * FROM products ORDER BY created_at DESC').all();
    res.json({ products: rows.map((r) => mapProductRow(r as Record<string, unknown>)) });
    return;
  }
  if (mine) {
    const art = db.prepare('SELECT id FROM artisans WHERE user_id = ?').get(req.artisanUser!.id) as { id: string } | undefined;
    if (!art) {
      res.json({ products: [] });
      return;
    }
    const rows = db.prepare('SELECT * FROM products WHERE artisan_id = ? ORDER BY updated_at DESC').all(art.id);
    res.json({ products: rows.map((r) => mapProductRow(r as Record<string, unknown>)) });
    return;
  }

  const rows = db.prepare("SELECT * FROM products WHERE status = 'active' ORDER BY created_at DESC").all();
  res.json({ products: rows.map((r) => mapProductRow(r as Record<string, unknown>)) });
});

app.post('/api/store/products', requireArtisan, (req: AuthedRequest, res) => {
  try {
    const user = req.artisanUser!;
    const artisanId = ensureArtisanProfileForUser(user);
    const artisan = mapArtisanRow(
      db.prepare('SELECT * FROM artisans WHERE id = ?').get(artisanId) as Record<string, unknown>
    );

    const b = req.body || {};
    const title = String(b.title || '').trim();
    const category = String(b.category || '').trim();
    const price = Number(b.price);
    const stock = Math.max(0, Math.floor(Number(b.stock)));
    const prepDays = Math.max(1, Math.floor(Number(b.prepDays || 7)));
    const state = String(b.state || artisan.state || 'Karnataka').trim();

    if (title.length < 2 || !category || !Number.isFinite(price) || price <= 0 || !Number.isFinite(stock)) {
      res.status(400).json({ error: 'Title, category, valid workshop price (₹), and stock are required.' });
      return;
    }

    const id = newId('prd');
    const accessionCode = generateAccessionCode(state, title);
    const now = new Date().toISOString();
    const initialHistory: ProductEditEntry[] = [
      {
        timestamp: now,
        editorName: artisan.studioName,
        summary: 'Published live to KalaSetu Archive',
        newPrice: price,
        newStock: stock,
      },
    ];

    db.prepare(`
      INSERT INTO products (
        id, accession_code, artisan_id, artisan_name, artisan_location, title, category, subcategory,
        price, stock, prep_days, state, region, materials_json, technique, dimensions,
        description, story, care_instructions, tags_json, images_json, status,
        rating_avg, review_count, edit_history_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0, 0, ?, ?, ?)
    `).run(
      id,
      accessionCode,
      artisan.id,
      artisan.studioName,
      `${artisan.location}, ${artisan.state}`,
      title.slice(0, 160),
      category.slice(0, 80),
      String(b.subcategory || '').trim().slice(0, 80),
      price,
      stock,
      prepDays,
      state.slice(0, 80),
      String(b.region || artisan.location || '').trim().slice(0, 120),
      JSON.stringify(Array.isArray(b.materials) ? b.materials.slice(0, 20) : []),
      String(b.technique || '').trim().slice(0, 400),
      String(b.dimensions || '').trim().slice(0, 120),
      String(b.description || '').trim().slice(0, 3000),
      String(b.story || '').trim().slice(0, 4000),
      String(b.careInstructions || '').trim().slice(0, 1000),
      JSON.stringify(Array.isArray(b.tags) ? b.tags.slice(0, 15) : []),
      JSON.stringify(Array.isArray(b.images) ? b.images.slice(0, 4) : []),
      JSON.stringify(initialHistory),
      now,
      now
    );

    const created = mapProductRow(
      db.prepare('SELECT * FROM products WHERE id = ?').get(id) as Record<string, unknown>
    );
    res.status(201).json({ product: created });
  } catch (error) {
    console.error('Create product error:', error);
    res.status(500).json({ error: 'Unable to publish craft creation.' });
  }
});

app.patch('/api/store/products/:id', requireArtisan, (req: AuthedRequest, res) => {
  const user = req.artisanUser!;
  const artisanId = ensureArtisanProfileForUser(user);
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Craft not found.' });
    return;
  }
  const existing = mapProductRow(row);
  if (existing.artisanId !== artisanId && user.email.toLowerCase() !== ADMIN_EMAIL) {
    res.status(403).json({ error: 'Only the originating workshop can modify this craft.' });
    return;
  }

  const b = req.body || {};
  const nextTitle = typeof b.title === 'string' && b.title.trim().length >= 2 ? b.title.trim().slice(0, 160) : existing.title;
  const nextPrice = Number.isFinite(Number(b.price)) && Number(b.price) > 0 ? Number(b.price) : existing.price;
  const nextStock = Number.isFinite(Number(b.stock)) && Number(b.stock) >= 0 ? Math.floor(Number(b.stock)) : existing.stock;
  const nextPrepDays = Number.isFinite(Number(b.prepDays)) && Number(b.prepDays) >= 1 ? Math.floor(Number(b.prepDays)) : existing.prepDays;
  const nextStatus = b.status === 'archived' || b.status === 'active' ? b.status : existing.status;
  const nextDescription = typeof b.description === 'string' ? b.description.trim().slice(0, 3000) : existing.description;
  const nextStory = typeof b.story === 'string' ? b.story.trim().slice(0, 4000) : existing.story;
  const nextCategory = typeof b.category === 'string' && b.category.trim() ? b.category.trim() : existing.category;
  const nextState = typeof b.state === 'string' && b.state.trim() ? b.state.trim() : existing.state;

  const now = new Date().toISOString();
  const changes: string[] = [];
  if (nextPrice !== existing.price) changes.push(`Price ₹${existing.price} → ₹${nextPrice}`);
  if (nextStock !== existing.stock) changes.push(`Stock ${existing.stock} → ${nextStock}`);
  if (nextTitle !== existing.title) changes.push('Title updated');
  if (nextStatus !== existing.status) changes.push(`Status → ${nextStatus}`);
  if (changes.length === 0) changes.push('Details refreshed');

  const updatedHistory: ProductEditEntry[] = [
    ...existing.editHistory,
    {
      timestamp: now,
      editorName: existing.artisanName,
      summary: changes.join(' · '),
      previousPrice: existing.price,
      newPrice: nextPrice,
      previousStock: existing.stock,
      newStock: nextStock,
    },
  ];

  db.prepare(`
    UPDATE products
    SET title = ?, category = ?, price = ?, stock = ?, prep_days = ?, state = ?,
        description = ?, story = ?, status = ?, edit_history_json = ?, updated_at = ?
    WHERE id = ?
  `).run(
    nextTitle,
    nextCategory,
    nextPrice,
    nextStock,
    nextPrepDays,
    nextState,
    nextDescription,
    nextStory,
    nextStatus,
    JSON.stringify(updatedHistory),
    now,
    existing.id
  );

  const updated = mapProductRow(
    db.prepare('SELECT * FROM products WHERE id = ?').get(existing.id) as Record<string, unknown>
  );
  res.json({ product: updated });
});

app.delete('/api/store/products/:id', requireArtisan, (req: AuthedRequest, res) => {
  const user = req.artisanUser!;
  const artisanId = ensureArtisanProfileForUser(user);
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Craft not found.' });
    return;
  }
  const existing = mapProductRow(row);
  if (existing.artisanId !== artisanId && user.email.toLowerCase() !== ADMIN_EMAIL) {
    res.status(403).json({ error: 'Unauthorized.' });
    return;
  }
  const now = new Date().toISOString();
  const updatedHistory = [
    ...existing.editHistory,
    { timestamp: now, editorName: existing.artisanName, summary: 'Archived (historical provenance retained)' },
  ];
  db.prepare(`UPDATE products SET status = 'archived', edit_history_json = ?, updated_at = ? WHERE id = ?`).run(
    JSON.stringify(updatedHistory),
    now,
    existing.id
  );
  res.json({ ok: true, archived: true });
});

// ---------------------------------------------------------------------------
// Store: Wishlist
// ---------------------------------------------------------------------------
app.get('/api/store/wishlist', requireCustomer, (req: AuthedRequest, res) => {
  const rows = db
    .prepare('SELECT product_id FROM wishlists WHERE customer_id = ? ORDER BY created_at DESC')
    .all(req.customerUser!.id) as Array<{ product_id: string }>;
  res.json({ productIds: rows.map((r) => r.product_id) });
});

app.post('/api/store/wishlist/toggle', requireCustomer, (req: AuthedRequest, res) => {
  const productId = String(req.body?.productId || '').trim();
  if (!productId) {
    res.status(400).json({ error: 'Product ID required.' });
    return;
  }
  const exists = db
    .prepare('SELECT 1 FROM wishlists WHERE customer_id = ? AND product_id = ?')
    .get(req.customerUser!.id, productId);
  if (exists) {
    db.prepare('DELETE FROM wishlists WHERE customer_id = ? AND product_id = ?').run(req.customerUser!.id, productId);
  } else {
    db.prepare('INSERT INTO wishlists (customer_id, product_id, created_at) VALUES (?, ?, ?)').run(
      req.customerUser!.id,
      productId,
      new Date().toISOString()
    );
  }
  const rows = db
    .prepare('SELECT product_id FROM wishlists WHERE customer_id = ? ORDER BY created_at DESC')
    .all(req.customerUser!.id) as Array<{ product_id: string }>;
  res.json({ productIds: rows.map((r) => r.product_id), wishlisted: !exists });
});

// ---------------------------------------------------------------------------
// Payments (Razorpay Create Order & Verify)
// ---------------------------------------------------------------------------
app.post('/api/payments/razorpay/create-order', requireCustomer, async (req: AuthedRequest, res) => {
  const amount = Math.round(Number(req.body?.amount || 0));
  if (!Number.isFinite(amount) || amount < 1) {
    res.status(400).json({ error: 'Valid payable amount is required.' });
    return;
  }

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (keyId && keySecret) {
    try {
      const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amount * 100,
          currency: 'INR',
          receipt: `ks_${Date.now()}`,
        }),
        signal: AbortSignal.timeout(6_000),
      });
      if (!rzpRes.ok) {
        throw new Error(await rzpRes.text());
      }
      const orderData = (await rzpRes.json()) as { id: string; amount: number; currency: string };
      res.json({ mode: 'live', keyId, orderId: orderData.id, amount: orderData.amount, currency: orderData.currency });
      return;
    } catch (err) {
      console.error('Razorpay order error:', err);
      res.status(502).json({ error: 'Unable to reach Razorpay payment gateway right now. Please retry or choose Cash on Delivery.' });
      return;
    }
  }

  // Signed test/simulation mode when Razorpay secrets are not attached
  const orderId = `order_sim_${crypto.randomBytes(6).toString('hex')}`;
  res.json({ mode: 'simulated', keyId: 'rzp_test_kalasetu', orderId, amount: amount * 100, currency: 'INR' });
});

app.post('/api/payments/razorpay/verify', requireCustomer, (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature, mode } = req.body || {};
  if (!razorpay_order_id || !razorpay_payment_id) {
    res.status(400).json({ error: 'Missing payment verification tokens.' });
    return;
  }

  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (keySecret && mode === 'live') {
    const expected = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');
    if (expected !== razorpay_signature) {
      res.status(400).json({ error: 'Payment signature verification failed.' });
      return;
    }
  }

  res.json({ verified: true, razorpayOrderId: razorpay_order_id, razorpayPaymentId: razorpay_payment_id });
});

// ---------------------------------------------------------------------------
// Store: Orders (7-Stage Tracking & After-Sales)
// ---------------------------------------------------------------------------
app.get('/api/store/orders', requireAnySignedIn, (req: AuthedRequest, res) => {
  const scope = req.query.scope;
  const isAdmin =
    req.customerUser?.email.toLowerCase() === ADMIN_EMAIL ||
    req.artisanUser?.email.toLowerCase() === ADMIN_EMAIL;

  if (scope === 'admin' && isAdmin) {
    const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
    res.json({ orders: rows.map((r) => mapOrderRow(r as Record<string, unknown>)) });
    return;
  }

  if (scope === 'artisan' && req.artisanUser) {
    const art = db.prepare('SELECT id FROM artisans WHERE user_id = ?').get(req.artisanUser.id) as { id: string } | undefined;
    if (!art) {
      res.json({ orders: [] });
      return;
    }
    const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
    const mapped = rows
      .map((r) => mapOrderRow(r as Record<string, unknown>))
      .filter((o) => o.items.some((item) => item.artisanId === art.id));
    res.json({ orders: mapped });
    return;
  }

  if (req.customerUser) {
    const rows = db
      .prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC')
      .all(req.customerUser.id);
    res.json({ orders: rows.map((r) => mapOrderRow(r as Record<string, unknown>)) });
    return;
  }

  res.status(401).json({ error: 'Sign in required for requested order scope.' });
});

const recentOrderIdempotency = new Map<string, { orderId: string; expiresAt: number }>();

app.post('/api/store/orders', requireCustomer, (req: AuthedRequest, res) => {
  const customer = req.customerUser!;
  const idempHeader = String(req.headers['x-idempotency-key'] || '').trim();
  const idempKey = idempHeader ? `${customer.id}:${idempHeader}` : '';
  if (idempKey) {
    const cached = recentOrderIdempotency.get(idempKey);
    if (cached && cached.expiresAt > Date.now()) {
      const existingRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(cached.orderId) as Record<string, unknown> | undefined;
      if (existingRow) {
        res.status(201).json({ order: mapOrderRow(existingRow) });
        return;
      }
    }
  }

  const b = req.body || {};
  const rawItems: Array<{ productId: string; quantity: number }> = Array.isArray(b.items) ? b.items : [];
  if (rawItems.length === 0) {
    res.status(400).json({ error: 'Your cart is empty.' });
    return;
  }

  const phone = String(b.customerPhone || customer.phone || '').trim();
  const address = String(b.deliveryAddress || '').trim();
  const city = String(b.deliveryCity || '').trim();
  const state = String(b.deliveryState || 'Karnataka').trim();
  const pin = String(b.deliveryPin || '').trim();

  if (!phone || !address || !city) {
    res.status(400).json({ error: 'Contact phone, city, and delivery address are required.' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const resolvedItems: OrderItem[] = [];
    let subtotal = 0;

    for (const reqItem of rawItems) {
      const qty = Math.max(1, Math.floor(Number(reqItem.quantity || 1)));
      const pRow = db.prepare('SELECT * FROM products WHERE id = ?').get(String(reqItem.productId)) as
        | Record<string, unknown>
        | undefined;
      if (!pRow) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'One of the pieces in your bag is no longer available.' });
        return;
      }
      const product = mapProductRow(pRow);
      if (product.status !== 'active' || product.stock < qty) {
        db.exec('ROLLBACK');
        res.status(409).json({
          error: `Insufficient stock for "${product.title}" (${product.stock} available).`,
        });
        return;
      }

      db.prepare('UPDATE products SET stock = stock - ?, updated_at = ? WHERE id = ?').run(
        qty,
        new Date().toISOString(),
        product.id
      );

      subtotal += product.price * qty;
      resolvedItems.push({
        productId: product.id,
        accessionCode: product.accessionCode,
        title: product.title,
        artisanId: product.artisanId,
        artisanName: product.artisanName,
        price: product.price,
        quantity: qty,
        image: product.images[0],
      });
    }

    const deliveryFee = calculateDeliveryFee(subtotal);
    const total = subtotal + deliveryFee;
    const paymentMethod = b.paymentMethod === 'Razorpay' ? 'Razorpay' : 'Cash on Delivery';
    const paymentStatus = paymentMethod === 'Razorpay' && b.razorpayPaymentId ? 'Paid' : 'Pending';
    const now = new Date().toISOString();
    const orderId = newId('ord');
    const stageHistory = [
      {
        stage: 'Order Placed',
        timestamp: now,
        note: `Order received (${paymentMethod})`,
      },
    ];

    db.prepare(`
      INSERT INTO orders (
        id, customer_id, customer_name, customer_email, customer_phone,
        delivery_address, delivery_city, delivery_state, delivery_pin,
        items_json, subtotal, delivery_fee, total, payment_method, payment_status,
        razorpay_order_id, razorpay_payment_id, stage, stage_history_json, after_sales_json,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Order Placed', ?, NULL, ?, ?)
    `).run(
      orderId,
      customer.id,
      customer.name,
      customer.email,
      phone,
      address,
      city,
      state,
      pin,
      JSON.stringify(resolvedItems),
      subtotal,
      deliveryFee,
      total,
      paymentMethod,
      paymentStatus,
      b.razorpayOrderId || null,
      b.razorpayPaymentId || null,
      JSON.stringify(stageHistory),
      now,
      now
    );

    // Persist phone back to customer if missing
    if (!customer.phone && phone) {
      db.prepare('UPDATE users SET phone = ?, updated_at = ? WHERE id = ?').run(phone, now, customer.id);
    }

    db.exec('COMMIT');
    if (idempKey) {
      recentOrderIdempotency.set(idempKey, { orderId, expiresAt: Date.now() + 120_000 });
    }
    const order = mapOrderRow(
      db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>
    );
    res.status(201).json({ order });
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    console.error('Create order error:', error);
    res.status(500).json({ error: 'Unable to place order. Please try again.' });
  }
});

app.patch('/api/store/orders/:id', requireAnySignedIn, (req: AuthedRequest, res) => {
  const row = db.prepare('SELECT * FROM orders WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const order = mapOrderRow(row);
  const b = req.body || {};
  const now = new Date().toISOString();

  // Customer actions
  if (b.actor === 'customer' || (!b.actor && req.customerUser && order.customerId === req.customerUser.id)) {
    if (!req.customerUser || order.customerId !== req.customerUser.id) {
      res.status(403).json({ error: 'Unauthorized order update.' });
      return;
    }

    if (b.action === 'cancel') {
      if (!canCustomerCancelOrder(order.stage)) {
        res.status(400).json({ error: 'Order can only be cancelled before workshop preparation begins.' });
        return;
      }
      // Restock items
      for (const it of order.items) {
        db.prepare('UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?').run(
          it.quantity,
          now,
          it.productId
        );
      }
      const nextPayStatus = order.paymentStatus === 'Paid' ? 'Refunded' : order.paymentStatus;
      const nextHist = [...order.stageHistory, { stage: 'Cancelled' as OrderStage, timestamp: now, note: 'Cancelled by customer' }];
      db.prepare(`UPDATE orders SET stage = 'Cancelled', payment_status = ?, stage_history_json = ?, updated_at = ? WHERE id = ?`).run(
        nextPayStatus,
        JSON.stringify(nextHist),
        now,
        order.id
      );
      const updated = mapOrderRow(db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>);
      res.json({ order: updated });
      return;
    }

    if (b.action === 'after_sales') {
      if (!canCustomerRequestAfterSales(order.stage, Boolean(order.afterSales))) {
        res.status(400).json({ error: 'After-sales requests are available once an order is Delivered.' });
        return;
      }
      const type = ['Return & Refund', 'Refund Only', 'Exchange'].includes(b.type) ? b.type : 'Return & Refund';
      const reason = String(b.reason || 'Damaged in transit').trim();
      const details = String(b.details || '').trim().slice(0, 1000);
      const nextStage: OrderStage = type === 'Exchange' ? 'Exchange Requested' : 'Return Requested';
      const afterSales = {
        type,
        reason,
        details,
        status: 'Pending Review',
        requestedAt: now,
        updatedAt: now,
      };
      const nextHist = [...order.stageHistory, { stage: nextStage, timestamp: now, note: `${type}: ${reason}` }];
      db.prepare(`UPDATE orders SET stage = ?, after_sales_json = ?, stage_history_json = ?, updated_at = ? WHERE id = ?`).run(
        nextStage,
        JSON.stringify(afterSales),
        JSON.stringify(nextHist),
        now,
        order.id
      );
      const updated = mapOrderRow(db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>);
      res.json({ order: updated });
      return;
    }
  }

  // Artisan / Admin actions
  const art = req.artisanUser
    ? (db.prepare('SELECT id FROM artisans WHERE user_id = ?').get(req.artisanUser.id) as { id: string } | undefined)
    : undefined;
  const isOrderArtisan = Boolean(art && order.items.some((i) => i.artisanId === art.id));
  const isAdmin = req.artisanUser?.email.toLowerCase() === ADMIN_EMAIL || req.customerUser?.email.toLowerCase() === ADMIN_EMAIL;

  if (!isOrderArtisan && !isAdmin) {
    res.status(403).json({ error: 'Unauthorized order fulfillment action.' });
    return;
  }

  if (b.action === 'advance_stage' && typeof b.stage === 'string') {
    const nextStage = b.stage as OrderStage;
    const nextPayStatus =
      nextStage === 'Delivered' && order.paymentMethod === 'Cash on Delivery' ? 'Paid' : order.paymentStatus;
    const nextHist = [
      ...order.stageHistory,
      { stage: nextStage, timestamp: now, note: String(b.note || `Updated to ${nextStage}`) },
    ];
    db.prepare(`UPDATE orders SET stage = ?, payment_status = ?, stage_history_json = ?, updated_at = ? WHERE id = ?`).run(
      nextStage,
      nextPayStatus,
      JSON.stringify(nextHist),
      now,
      order.id
    );
    const updated = mapOrderRow(db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>);
    res.json({ order: updated });
    return;
  }

  if (b.action === 'cancel_refund') {
    for (const it of order.items) {
      db.prepare('UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?').run(it.quantity, now, it.productId);
    }
    const nextHist = [...order.stageHistory, { stage: 'Cancelled' as OrderStage, timestamp: now, note: 'Cancelled & refunded by workshop' }];
    db.prepare(`UPDATE orders SET stage = 'Cancelled', payment_status = 'Refunded', stage_history_json = ?, updated_at = ? WHERE id = ?`).run(
      JSON.stringify(nextHist),
      now,
      order.id
    );
    const updated = mapOrderRow(db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>);
    res.json({ order: updated });
    return;
  }

  if (b.action === 'resolve_after_sales' && order.afterSales) {
    const decision = String(b.decision || '');
    const reply = String(b.artisanReply || '').trim().slice(0, 600);
    let afterStatus = order.afterSales.status;
    let nextStage = order.stage;
    let nextPayStatus = order.paymentStatus;

    if (decision === 'approve_pickup') {
      afterStatus = 'Approved & Pickup Scheduled';
    } else if (decision === 'refund_restock') {
      afterStatus = 'Refunded & Restocked';
      nextStage = 'Returned';
      nextPayStatus = 'Refunded';
      for (const it of order.items) {
        db.prepare('UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?').run(it.quantity, now, it.productId);
      }
    } else if (decision === 'complete_exchange') {
      afterStatus = 'Exchange Completed';
      nextStage = 'Exchanged';
    } else if (decision === 'decline') {
      afterStatus = 'Declined';
      nextStage = 'Delivered';
    }

    const updatedAfter = {
      ...order.afterSales,
      status: afterStatus,
      artisanReply: reply || order.afterSales.artisanReply,
      updatedAt: now,
    };
    const nextHist = [...order.stageHistory, { stage: nextStage, timestamp: now, note: `After-sales: ${afterStatus}` }];
    db.prepare(
      `UPDATE orders SET stage = ?, payment_status = ?, after_sales_json = ?, stage_history_json = ?, updated_at = ? WHERE id = ?`
    ).run(nextStage, nextPayStatus, JSON.stringify(updatedAfter), JSON.stringify(nextHist), now, order.id);

    const updated = mapOrderRow(db.prepare('SELECT * FROM orders WHERE id = ?').get(order.id) as Record<string, unknown>);
    res.json({ order: updated });
    return;
  }

  res.status(400).json({ error: 'Unsupported order action.' });
});

// ---------------------------------------------------------------------------
// Store: Bulk Orders & Custom Commissions
// ---------------------------------------------------------------------------
app.get('/api/store/bulk-enquiries', requireAnySignedIn, (req: AuthedRequest, res) => {
  const scope = req.query.scope;
  if (scope === 'artisan' && req.artisanUser) {
    const art = db.prepare('SELECT id FROM artisans WHERE user_id = ?').get(req.artisanUser.id) as { id: string } | undefined;
    if (!art) {
      res.json({ enquiries: [] });
      return;
    }
    const rows = db.prepare('SELECT * FROM bulk_enquiries WHERE artisan_id = ? ORDER BY created_at DESC').all(art.id);
    res.json({ enquiries: rows.map((r) => mapBulkRow(r as Record<string, unknown>)) });
    return;
  }
  if (req.customerUser) {
    const rows = db
      .prepare('SELECT * FROM bulk_enquiries WHERE customer_id = ? ORDER BY created_at DESC')
      .all(req.customerUser.id);
    res.json({ enquiries: rows.map((r) => mapBulkRow(r as Record<string, unknown>)) });
    return;
  }
  res.status(401).json({ error: 'Sign in required.' });
});

app.post('/api/store/bulk-enquiries', requireCustomer, (req: AuthedRequest, res) => {
  const customer = req.customerUser!;
  const b = req.body || {};
  const artisanId = String(b.artisanId || '').trim();
  const artRow = db.prepare('SELECT * FROM artisans WHERE id = ?').get(artisanId) as Record<string, unknown> | undefined;
  if (!artRow) {
    res.status(404).json({ error: 'Target artisan workshop not found.' });
    return;
  }
  const artisan = mapArtisanRow(artRow);

  const quantity = Math.max(2, Math.floor(Number(b.quantity || 2)));
  const targetUnitPrice = Math.max(1, Number(b.targetUnitPrice || 1000));
  const requiredDate = String(b.requiredDate || '').trim();
  const contactPhone = String(b.contactPhone || customer.phone || '').trim();
  const deliveryAddress = String(b.deliveryAddress || '').trim();
  const deliveryCity = String(b.deliveryCity || '').trim();
  const deliveryState = String(b.deliveryState || 'Karnataka').trim();
  const deliveryPin = String(b.deliveryPin || '').trim();

  if (!requiredDate || !contactPhone || !deliveryAddress || !deliveryCity || !deliveryPin) {
    res.status(400).json({ error: 'Please complete delivery date, contact phone, city, PIN code, and full address.' });
    return;
  }

  const now = new Date().toISOString();
  const id = newId('blk');
  const stageHistory = [{ status: 'New', timestamp: now, note: 'Bulk commission request submitted' }];

  db.prepare(`
    INSERT INTO bulk_enquiries (
      id, product_id, product_title, artisan_id, artisan_name, customer_id, customer_name, customer_email,
      quantity, target_unit_price, required_date, customization_notes, contact_phone, delivery_mode,
      delivery_city, delivery_state, delivery_pin, delivery_address, payment_method, payment_status,
      billing_note, status, stage_history_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Unpaid', ?, 'New', ?, ?, ?)
  `).run(
    id,
    b.productId ? String(b.productId) : null,
    String(b.productTitle || 'Custom Workshop Commission').trim().slice(0, 160),
    artisan.id,
    artisan.studioName,
    customer.id,
    customer.name,
    customer.email,
    quantity,
    targetUnitPrice,
    requiredDate,
    String(b.customizationNotes || '').trim().slice(0, 1500),
    contactPhone,
    String(b.deliveryMode || 'Insured Courier Parcel'),
    deliveryCity,
    deliveryState,
    deliveryPin,
    deliveryAddress,
    String(b.paymentMethod || '50% Workshop Advance + 50% on Delivery'),
    String(b.billingNote || '').trim().slice(0, 300),
    JSON.stringify(stageHistory),
    now,
    now
  );

  const created = mapBulkRow(db.prepare('SELECT * FROM bulk_enquiries WHERE id = ?').get(id) as Record<string, unknown>);
  res.status(201).json({ enquiry: created });
});

app.patch('/api/store/bulk-enquiries/:id', requireAnySignedIn, (req: AuthedRequest, res) => {
  const row = db.prepare('SELECT * FROM bulk_enquiries WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Bulk commission request not found.' });
    return;
  }
  const existing = mapBulkRow(row);
  const b = req.body || {};
  const now = new Date().toISOString();

  // Customer actions on bulk enquiry
  if (b.actor === 'customer') {
    if (!req.customerUser || existing.customerId !== req.customerUser.id) {
      res.status(403).json({ error: 'Unauthorized bulk request update.' });
      return;
    }

    if (b.action === 'pay') {
      const paymentType = b.paymentType === 'Full Balance' ? 'Full Balance' : 'Advance';
      const nextPayStatus = paymentType === 'Full Balance' ? 'Paid in Full' : 'Advance Paid';
      const nextStatus = existing.status === 'Quote Sent' ? 'Accepted' : existing.status;
      const nextHist = [
        ...existing.stageHistory,
        { status: nextStatus, timestamp: now, note: `${nextPayStatus} recorded (${b.utrReference || 'Online'})` },
      ];
      db.prepare(`
        UPDATE bulk_enquiries
        SET payment_method = ?, payment_type = ?, payment_status = ?, utr_reference = ?,
            status = ?, stage_history_json = ?, updated_at = ?
        WHERE id = ?
      `).run(
        String(b.paymentMethod || existing.paymentMethod),
        paymentType,
        nextPayStatus,
        String(b.utrReference || '').trim().slice(0, 120),
        nextStatus,
        JSON.stringify(nextHist),
        now,
        existing.id
      );
      const updated = mapBulkRow(db.prepare('SELECT * FROM bulk_enquiries WHERE id = ?').get(existing.id) as Record<string, unknown>);
      res.json({ enquiry: updated });
      return;
    }

    if (b.action === 'edit_delivery') {
      if (['Dispatched & Shipped', 'Delivered', 'Declined', 'Cancelled'].includes(existing.status)) {
        res.status(400).json({ error: 'Delivery details cannot be modified after dispatch.' });
        return;
      }
      db.prepare(`
        UPDATE bulk_enquiries
        SET contact_phone = ?, delivery_mode = ?, delivery_city = ?, delivery_state = ?,
            delivery_pin = ?, delivery_address = ?, updated_at = ?
        WHERE id = ?
      `).run(
        String(b.contactPhone || existing.contactPhone),
        String(b.deliveryMode || existing.deliveryMode),
        String(b.deliveryCity || existing.deliveryCity),
        String(b.deliveryState || existing.deliveryState),
        String(b.deliveryPin || existing.deliveryPin),
        String(b.deliveryAddress || existing.deliveryAddress),
        now,
        existing.id
      );
      const updated = mapBulkRow(db.prepare('SELECT * FROM bulk_enquiries WHERE id = ?').get(existing.id) as Record<string, unknown>);
      res.json({ enquiry: updated });
      return;
    }

    if (b.action === 'cancel') {
      if (['In Craft Production', 'Dispatched & Shipped', 'Delivered'].includes(existing.status)) {
        res.status(400).json({ error: 'Cannot cancel once craft production or shipping has begun.' });
        return;
      }
      const nextHist = [...existing.stageHistory, { status: 'Cancelled' as const, timestamp: now, note: 'Cancelled by buyer' }];
      db.prepare(`UPDATE bulk_enquiries SET status = 'Cancelled', stage_history_json = ?, updated_at = ? WHERE id = ?`).run(
        JSON.stringify(nextHist),
        now,
        existing.id
      );
      const updated = mapBulkRow(db.prepare('SELECT * FROM bulk_enquiries WHERE id = ?').get(existing.id) as Record<string, unknown>);
      res.json({ enquiry: updated });
      return;
    }
  }

  // Artisan actions
  if (!req.artisanUser) {
    res.status(401).json({ error: 'Artisan sign-in required.' });
    return;
  }
  const art = db.prepare('SELECT id FROM artisans WHERE user_id = ?').get(req.artisanUser.id) as { id: string } | undefined;
  if (!art || art.id !== existing.artisanId) {
    res.status(403).json({ error: 'Only the commissioned workshop can update this request.' });
    return;
  }

  const nextQuotedUnit = b.quotedUnitPrice != null ? Number(b.quotedUnitPrice) : existing.quotedUnitPrice ?? existing.targetUnitPrice;
  const nextShipping = b.shippingFee != null ? Number(b.shippingFee) : existing.shippingFee ?? 0;
  const nextAdvancePct = b.advancePercent != null ? Number(b.advancePercent) : existing.advancePercent ?? 50;
  const totals = calculateBulkQuoteTotals({
    quantity: existing.quantity,
    unitPrice: nextQuotedUnit,
    shippingFee: nextShipping,
    advancePercent: nextAdvancePct,
  });

  const nextStatus = typeof b.status === 'string' ? b.status : existing.status;
  const nextPayStatus = typeof b.paymentStatus === 'string' ? b.paymentStatus : existing.paymentStatus;
  const nextHist =
    nextStatus !== existing.status
      ? [...existing.stageHistory, { status: nextStatus, timestamp: now, note: String(b.artisanReply || nextStatus) }]
      : existing.stageHistory;

  db.prepare(`
    UPDATE bulk_enquiries
    SET status = ?, payment_status = ?, quoted_unit_price = ?, shipping_fee = ?, total_quoted = ?,
        advance_percent = ?, advance_amount = ?, est_dispatch_date = ?, tracking_info = ?,
        artisan_reply = ?, decline_reason = ?, stage_history_json = ?, updated_at = ?
    WHERE id = ?
  `).run(
    nextStatus,
    nextPayStatus,
    nextQuotedUnit,
    nextShipping,
    totals.totalQuoted,
    nextAdvancePct,
    totals.advanceAmount,
    b.estDispatchDate !== undefined ? String(b.estDispatchDate || '') : existing.estDispatchDate || '',
    b.trackingInfo !== undefined ? String(b.trackingInfo || '') : existing.trackingInfo || '',
    b.artisanReply !== undefined ? String(b.artisanReply || '') : existing.artisanReply || '',
    b.declineReason !== undefined ? String(b.declineReason || '') : existing.declineReason || '',
    JSON.stringify(nextHist),
    now,
    existing.id
  );

  const updated = mapBulkRow(db.prepare('SELECT * FROM bulk_enquiries WHERE id = ?').get(existing.id) as Record<string, unknown>);
  res.json({ enquiry: updated });
});

// ---------------------------------------------------------------------------
// Store: Reviews
// ---------------------------------------------------------------------------
app.get('/api/store/reviews', (req, res) => {
  const productId = req.query.productId ? String(req.query.productId) : null;
  const rows = productId
    ? db.prepare('SELECT * FROM reviews WHERE product_id = ? ORDER BY created_at DESC').all(productId)
    : db.prepare('SELECT * FROM reviews ORDER BY created_at DESC LIMIT 100').all();
  res.json({ reviews: rows.map((r) => mapReviewRow(r as Record<string, unknown>)) });
});

app.post('/api/store/reviews', requireCustomer, (req: AuthedRequest, res) => {
  const customer = req.customerUser!;
  const productId = String(req.body?.productId || '').trim();
  const rating = Math.min(5, Math.max(1, Math.round(Number(req.body?.rating || 5))));
  const comment = String(req.body?.comment || '').trim();
  if (!productId || !comment) {
    res.status(400).json({ error: 'Product ID and review impression comment are required.' });
    return;
  }
  const prod = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
  if (!prod) {
    res.status(404).json({ error: 'Craft not found.' });
    return;
  }

  const now = new Date().toISOString();
  const reviewId = newId('rev');
  db.prepare(`
    INSERT INTO reviews (id, product_id, customer_id, customer_name, rating, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(reviewId, productId, customer.id, customer.name, rating, comment.slice(0, 1500), now);

  const agg = db
    .prepare('SELECT AVG(rating) AS avg_r, COUNT(*) AS cnt FROM reviews WHERE product_id = ?')
    .get(productId) as { avg_r: number; cnt: number };
  db.prepare('UPDATE products SET rating_avg = ?, review_count = ? WHERE id = ?').run(
    Number((agg.avg_r || 0).toFixed(2)),
    agg.cnt || 0,
    productId
  );

  const review = mapReviewRow(db.prepare('SELECT * FROM reviews WHERE id = ?').get(reviewId) as Record<string, unknown>);
  res.status(201).json({ review, ratingAvg: Number((agg.avg_r || 0).toFixed(2)), reviewCount: agg.cnt || 0 });
});

// ---------------------------------------------------------------------------
// Store: Raw Materials & Material Requests
// ---------------------------------------------------------------------------
app.get('/api/store/raw-materials', (_req, res) => {
  const rows = db.prepare('SELECT * FROM raw_materials ORDER BY created_at DESC').all();
  res.json({ materials: rows.map((r) => mapRawMaterialRow(r as Record<string, unknown>)) });
});

app.post('/api/store/raw-materials', requireAnySignedIn, (req: AuthedRequest, res) => {
  const actor = req.artisanUser || req.customerUser!;
  const art = req.artisanUser
    ? (db.prepare('SELECT id, studio_name, state FROM artisans WHERE user_id = ?').get(req.artisanUser.id) as
        | { id: string; studio_name: string; state: string }
        | undefined)
    : undefined;
  const b = req.body || {};
  const title = String(b.title || '').trim();
  const category = String(b.category || 'Natural Fibers & Yarn').trim();
  const unit = String(b.unit || 'kg').trim();
  const unitPrice = Number(b.unitPrice);
  const minBulkQty = Math.max(1, Math.floor(Number(b.minBulkQty || 5)));
  const availableStock = Math.max(1, Math.floor(Number(b.availableStock || 50)));
  if (!title || !Number.isFinite(unitPrice) || unitPrice <= 0) {
    res.status(400).json({ error: 'Supply title and valid unit price (₹) are required.' });
    return;
  }

  const id = newId('mat');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO raw_materials (id, artisan_id, supplier_name, origin_state, category, title, unit, unit_price, min_bulk_qty, available_stock, description, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    art?.id || null,
    String(b.supplierName || art?.studio_name || actor.name).trim().slice(0, 140),
    String(b.originState || art?.state || 'Karnataka').trim().slice(0, 80),
    category,
    title.slice(0, 160),
    unit.slice(0, 40),
    unitPrice,
    minBulkQty,
    availableStock,
    String(b.description || '').trim().slice(0, 1000),
    now
  );
  const material = mapRawMaterialRow(
    db.prepare('SELECT * FROM raw_materials WHERE id = ?').get(id) as Record<string, unknown>
  );
  res.status(201).json({ material });
});

app.get('/api/store/material-requests', requireAnySignedIn, (req: AuthedRequest, res) => {
  const uid = (req.artisanUser || req.customerUser)!.id;
  const rows = db
    .prepare('SELECT * FROM material_requests WHERE requester_id = ? ORDER BY created_at DESC')
    .all(uid);
  res.json({ requests: rows.map((r) => mapMaterialRequestRow(r as Record<string, unknown>)) });
});

app.post('/api/store/material-requests', requireAnySignedIn, (req: AuthedRequest, res) => {
  const actor = req.artisanUser || req.customerUser!;
  const materialId = String(req.body?.materialId || '').trim();
  const mat = db.prepare('SELECT title FROM raw_materials WHERE id = ?').get(materialId) as { title: string } | undefined;
  if (!mat) {
    res.status(404).json({ error: 'Raw material supply lot not found.' });
    return;
  }
  const quantity = Math.max(1, Math.floor(Number(req.body?.quantity || 1)));
  const id = newId('mreq');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO material_requests (id, material_id, material_title, requester_id, requester_name, requester_email, quantity, notes, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Requested', ?)
  `).run(id, materialId, mat.title, actor.id, actor.name, actor.email, quantity, String(req.body?.notes || '').trim(), now);
  const request = mapMaterialRequestRow(
    db.prepare('SELECT * FROM material_requests WHERE id = ?').get(id) as Record<string, unknown>
  );
  res.status(201).json({ request });
});

// ---------------------------------------------------------------------------
// Store: Verification Access Requests & Admin Governance Console
// ---------------------------------------------------------------------------
app.get('/api/store/access-requests', requireAnySignedIn, (req: AuthedRequest, res) => {
  const isAdmin =
    req.customerUser?.email.toLowerCase() === ADMIN_EMAIL ||
    req.artisanUser?.email.toLowerCase() === ADMIN_EMAIL;
  if (isAdmin && req.query.all === '1') {
    const rows = db.prepare('SELECT * FROM access_requests ORDER BY created_at DESC').all();
    res.json({ requests: rows.map((r) => mapAccessRequestRow(r as Record<string, unknown>)) });
    return;
  }
  const uid = (req.artisanUser || req.customerUser)!.id;
  const rows = db.prepare('SELECT * FROM access_requests WHERE user_id = ? ORDER BY created_at DESC').all(uid);
  res.json({ requests: rows.map((r) => mapAccessRequestRow(r as Record<string, unknown>)) });
});

app.post('/api/store/access-requests', requireArtisan, (req: AuthedRequest, res) => {
  const user = req.artisanUser!;
  const artisanId = ensureArtisanProfileForUser(user);
  const art = mapArtisanRow(db.prepare('SELECT * FROM artisans WHERE id = ?').get(artisanId) as Record<string, unknown>);
  const reason = String(req.body?.reason || '').trim();
  if (reason.length < 5) {
    res.status(400).json({ error: 'Please briefly describe your workshop lineage for curatorial review.' });
    return;
  }
  const id = newId('acc');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO access_requests (id, artisan_id, user_id, studio_name, email, reason, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
  `).run(id, art.id, user.id, art.studioName, user.email, reason.slice(0, 1500), now, now);

  const created = mapAccessRequestRow(
    db.prepare('SELECT * FROM access_requests WHERE id = ?').get(id) as Record<string, unknown>
  );
  res.status(201).json({ request: created });
});

app.patch('/api/store/access-requests/:id', requireAdmin, (req, res) => {
  const status = req.body?.status === 'approved' ? 'approved' : 'declined';
  const adminNote = String(req.body?.adminNote || '').trim();
  const row = db.prepare('SELECT * FROM access_requests WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Access request not found.' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare('UPDATE access_requests SET status = ?, admin_note = ?, updated_at = ? WHERE id = ?').run(
    status,
    adminNote,
    now,
    String(row.id)
  );
  if (status === 'approved') {
    db.prepare('UPDATE artisans SET verified = 1, updated_at = ? WHERE id = ?').run(now, String(row.artisan_id));
  }
  const updated = mapAccessRequestRow(
    db.prepare('SELECT * FROM access_requests WHERE id = ?').get(String(row.id)) as Record<string, unknown>
  );
  res.json({ request: updated });
});

app.post('/api/store/admin/artisans/:id/verify', requireAdmin, (req, res) => {
  const verified = req.body?.verified ? 1 : 0;
  const art = db.prepare('SELECT id FROM artisans WHERE id = ?').get(req.params.id);
  if (!art) {
    res.status(404).json({ error: 'Artisan not found.' });
    return;
  }
  db.prepare('UPDATE artisans SET verified = ?, updated_at = ? WHERE id = ?').run(
    verified,
    new Date().toISOString(),
    req.params.id
  );
  const updated = mapArtisanRow(
    db.prepare('SELECT * FROM artisans WHERE id = ?').get(req.params.id) as Record<string, unknown>
  );
  res.json({ artisan: updated });
});

app.get('/api/store/admin/overview', requireAdmin, (_req, res) => {
  const artisans = db.prepare('SELECT * FROM artisans ORDER BY created_at DESC').all();
  const products = db.prepare('SELECT * FROM products ORDER BY created_at DESC').all();
  const orders = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
  const accessRequests = db.prepare('SELECT * FROM access_requests ORDER BY created_at DESC').all();
  const totalVolume = orders.reduce((acc, o) => acc + Number((o as Record<string, unknown>).total || 0), 0);

  res.json({
    kpis: {
      artisansCount: artisans.length,
      productsCount: products.length,
      ordersCount: orders.length,
      totalVolume,
    },
    artisans: artisans.map((r) => mapArtisanRow(r as Record<string, unknown>)),
    products: products.map((r) => mapProductRow(r as Record<string, unknown>)),
    orders: orders.map((r) => mapOrderRow(r as Record<string, unknown>)),
    accessRequests: accessRequests.map((r) => mapAccessRequestRow(r as Record<string, unknown>)),
  });
});

app.post('/api/store/newsletter', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Valid email address required.' });
    return;
  }
  db.prepare('INSERT OR IGNORE INTO newsletter (id, email, created_at) VALUES (?, ?, ?)').run(
    newId('nws'),
    email,
    new Date().toISOString()
  );
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// AI Endpoints (@google/genai Interactions API)
// ---------------------------------------------------------------------------
function sendAiError(res: express.Response, error: unknown, fallbackMsg: string): void {
  const raw = error instanceof Error ? error.message : fallbackMsg;
  const status = raw.startsWith('GEMINI_RATE_LIMIT')
    ? 429
    : raw.startsWith('GEMINI_UNAVAILABLE') || raw.startsWith('GEMINI_BUSY') || raw.startsWith('GEMINI_TIMEOUT')
    ? 503
    : 500;
  const cleanMsg = raw.replace(/^GEMINI_(?:UNAVAILABLE|TIMEOUT|BUSY|RATE_LIMIT):\s*/, '');
  res.status(status).json({ error: cleanMsg });
}

app.post('/api/ai/catalog', requireArtisan, async (req: AuthedRequest, res) => {
  if (!checkAiRateLimit(`catalog:${getClientIp(req)}`)) {
    res.status(429).json({ error: 'Too many AI cataloging requests. Please wait a moment.' });
    return;
  }
  try {
    const { imageDataUrl, notes } = req.body || {};
    if (!imageDataUrl || typeof imageDataUrl !== 'string') {
      res.status(400).json({ error: 'Please upload a craft photo first.' });
      return;
    }
    const result = await analyzeCraftPhotoForCatalog({ imageDataUrl, notes });
    res.json({ suggestion: result });
  } catch (error) {
    sendAiError(res, error, 'AI cataloging failed.');
  }
});

app.post('/api/ai/search', async (req, res) => {
  if (!checkAiRateLimit(`search:${getClientIp(req)}`)) {
    res.status(429).json({ error: 'Search rate limit reached. Please pause briefly.' });
    return;
  }
  try {
    const { queryText, imageDataUrl } = req.body || {};
    const rows = db.prepare("SELECT * FROM products WHERE status = 'active'").all();
    const products = rows.map((r) => mapProductRow(r as Record<string, unknown>));
    if (products.length === 0) {
      res.json({
        matchedIds: [],
        interpretation: 'No live artisan crafts are published yet. Invite an artisan to publish the first creation.',
      });
      return;
    }
    const result = await runAiSmartSearch({
      queryText: String(queryText || ''),
      imageDataUrl: typeof imageDataUrl === 'string' ? imageDataUrl : undefined,
      products,
    });
    res.json(result);
  } catch (error) {
    sendAiError(res, error, 'AI search failed.');
  }
});

app.get('/api/ai/chat-history', (req: AuthedRequest, res) => {
  const activeUser = req.customerUser || req.artisanUser;
  if (!activeUser) {
    res.json({ messages: [] });
    return;
  }
  const rows = db
    .prepare('SELECT * FROM chat_messages WHERE user_id = ? ORDER BY created_at ASC LIMIT 80')
    .all(activeUser.id);
  res.json({ messages: rows.map((r) => mapChatRow(r as Record<string, unknown>)) });
});

app.delete('/api/ai/chat-history', (req: AuthedRequest, res) => {
  const activeUser = req.customerUser || req.artisanUser;
  if (activeUser) {
    db.prepare('DELETE FROM chat_messages WHERE user_id = ?').run(activeUser.id);
  }
  res.json({ ok: true });
});

app.post('/api/ai/assistant', async (req: AuthedRequest, res) => {
  if (!checkAiRateLimit(`assistant:${getClientIp(req)}`)) {
    res.status(429).json({ error: 'Assistant rate limit reached. Please wait a moment.' });
    return;
  }
  try {
    const { message, currentProductId, giftFinder, clientHistory } = req.body || {};
    const cleanMsg = String(message || '').trim();
    if (!cleanMsg) {
      res.status(400).json({ error: 'Please enter a question.' });
      return;
    }

    const activeUser = req.customerUser || req.artisanUser;
    const roleContext = req.customerUser ? 'customer' : req.artisanUser ? 'artisan' : 'guest';
    const activeProducts = db
      .prepare("SELECT * FROM products WHERE status = 'active' ORDER BY created_at DESC LIMIT 40")
      .all()
      .map((r) => mapProductRow(r as Record<string, unknown>));

    let currentProduct = null;
    if (currentProductId) {
      const p = activeProducts.find((item) => item.id === currentProductId);
      if (p) {
        currentProduct = { title: p.title, category: p.category, state: p.state, price: p.price, story: p.story };
      }
    }

    const dbHistory = activeUser
      ? db
          .prepare('SELECT sender, content FROM chat_messages WHERE user_id = ? ORDER BY created_at DESC LIMIT 10')
          .all(activeUser.id)
          .reverse()
          .map((r) => ({ sender: (r as { sender: 'user' | 'assistant' }).sender, content: String((r as { content: string }).content) }))
      : Array.isArray(clientHistory)
      ? clientHistory.slice(-8)
      : [];

    const result = await runCraftConciergeAssistant({
      message: cleanMsg,
      history: dbHistory,
      catalogSummary: activeProducts.map((p) => ({
        id: p.id,
        title: p.title,
        category: p.category,
        state: p.state,
        price: p.price,
        artisanName: p.artisanName,
      })),
      currentProduct,
      userContext: activeUser
        ? {
            name: activeUser.name,
            role: activeUser.role,
            background: activeUser.background,
            interests: activeUser.interests,
          }
        : null,
      giftFinder: giftFinder || null,
    });

    if (activeUser) {
      const now = new Date().toISOString();
      const later = new Date(Date.now() + 10).toISOString();
      db.prepare(
        'INSERT INTO chat_messages (id, user_id, role_context, sender, content, product_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(newId('msg'), activeUser.id, roleContext, 'user', cleanMsg, currentProductId || null, now);
      db.prepare(
        'INSERT INTO chat_messages (id, user_id, role_context, sender, content, product_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(newId('msg'), activeUser.id, roleContext, 'assistant', result.reply, currentProductId || null, later);
    }

    res.json(result);
  } catch (error) {
    sendAiError(res, error, 'Assistant request failed.');
  }
});

app.post('/api/ai/artisan-insights', requireArtisan, async (req: AuthedRequest, res) => {
  if (!checkAiRateLimit(`insights:${getClientIp(req)}`)) {
    res.status(429).json({ error: 'Insights rate limit reached.' });
    return;
  }
  try {
    const user = req.artisanUser!;
    const artisanId = ensureArtisanProfileForUser(user);
    const artisan = mapArtisanRow(
      db.prepare('SELECT * FROM artisans WHERE id = ?').get(artisanId) as Record<string, unknown>
    );
    const products = db
      .prepare('SELECT * FROM products WHERE artisan_id = ?')
      .all(artisanId)
      .map((r) => mapProductRow(r as Record<string, unknown>));
    const orders = db
      .prepare('SELECT * FROM orders')
      .all()
      .map((r) => mapOrderRow(r as Record<string, unknown>))
      .filter((o) => o.items.some((i) => i.artisanId === artisanId));
    const bulkCount = (
      db.prepare('SELECT COUNT(*) AS cnt FROM bulk_enquiries WHERE artisan_id = ?').get(artisanId) as { cnt: number }
    ).cnt;

    const totalRevenue = orders
      .filter((o) => o.stage !== 'Cancelled')
      .reduce((acc, o) => acc + o.items.filter((i) => i.artisanId === artisanId).reduce((s, i) => s + i.price * i.quantity, 0), 0);

    const insights = await generateArtisanSalesInsights({
      studioName: artisan.studioName,
      state: artisan.state,
      specialization: artisan.specialization,
      productsCount: products.length,
      lowStockTitles: products.filter((p) => p.status === 'active' && p.stock <= 3).map((p) => p.title),
      totalRevenue,
      ordersCount: orders.length,
      bulkCount,
    });
    res.json({ insights });
  } catch (error) {
    sendAiError(res, error, 'Unable to generate insights.');
  }
});

app.get('/api/ai/craft-assessments', requireCustomer, (req: AuthedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM craft_assessments WHERE user_id = ? ORDER BY created_at DESC LIMIT 10')
    .all(req.customerUser!.id);
  res.json({ assessments: rows.map((r) => mapAssessmentRow(r as Record<string, unknown>)) });
});

app.post('/api/ai/craft-match', async (req: AuthedRequest, res) => {
  if (!checkAiRateLimit(`match:${getClientIp(req)}`)) {
    res.status(429).json({ error: 'Rate limit reached.' });
    return;
  }
  try {
    const responses = req.body?.responses;
    if (!responses || !Array.isArray(responses.interests)) {
      res.status(400).json({ error: 'Please complete the craft discovery questions.' });
      return;
    }
    const products = db
      .prepare("SELECT * FROM products WHERE status = 'active' LIMIT 30")
      .all()
      .map((r) => mapProductRow(r as Record<string, unknown>));

    const aiRes = await runAiCraftDiscoveryMatch({
      responses,
      catalogSummary: products.map((p) => ({
        id: p.id,
        title: p.title,
        category: p.category,
        state: p.state,
        price: p.price,
      })),
    });

    const recordId = newId('asm');
    const now = new Date().toISOString();
    if (req.customerUser) {
      db.prepare(`
        INSERT INTO craft_assessments (id, user_id, responses_json, recommendations_json, created_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(recordId, req.customerUser.id, JSON.stringify(responses), JSON.stringify(aiRes.recommendations), now);
    }

    res.json({
      assessment: {
        id: recordId,
        responses,
        recommendations: aiRes.recommendations,
        createdAt: now,
      },
    });
  } catch (error) {
    sendAiError(res, error, 'Craft match failed.');
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (req.path.startsWith('/api/')) {
    console.error('Unhandled API error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Unexpected server error.' });
    return;
  }
  next(err);
});

// ---------------------------------------------------------------------------
// Vite Dev Middleware / Production Static Server on Port 3000
// ---------------------------------------------------------------------------
async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
  console.log(`KalaSetu server listening on http://0.0.0.0:${PORT}`);
});
}

startServer().catch((err) => {
  console.error('Failed to start KalaSetu server:', err);
  process.exit(1);
});

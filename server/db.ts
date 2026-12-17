import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type {
  AccessRequest,
  ArtisanProfile,
  BulkEnquiry,
  ChatMessage,
  CraftAssessmentRecord,
  Lang,
  MaterialRequest,
  Order,
  Product,
  RawMaterial,
  Review,
  SavedAddress,
  UserAccount,
} from '../src/types.ts';

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'kalasetu.db');
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('customer', 'artisan')),
    name TEXT NOT NULL,
    password_hash TEXT,
    firebase_uid TEXT,
    preferred_lang TEXT NOT NULL DEFAULT 'en',
    phone TEXT NOT NULL DEFAULT '',
    saved_addresses_json TEXT NOT NULL DEFAULT '[]',
    background TEXT NOT NULL DEFAULT '',
    interests_json TEXT NOT NULL DEFAULT '[]',
    craft_goals TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(email, role)
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('customer', 'artisan')),
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS password_reset_otps (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('customer', 'artisan')),
    otp_hash TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS artisans (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE,
    studio_name TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT 'Karnataka',
    specialization TEXT NOT NULL DEFAULT 'Traditional Handicrafts',
    bio TEXT NOT NULL DEFAULT '',
    family_heritage TEXT NOT NULL DEFAULT '',
    experience_years INTEGER NOT NULL DEFAULT 5,
    monthly_capacity INTEGER NOT NULL DEFAULT 25,
    portrait_url TEXT NOT NULL DEFAULT '',
    verified INTEGER NOT NULL DEFAULT 0,
    readiness_progress_json TEXT NOT NULL DEFAULT '{"completedStepIds":[],"notes":""}',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    accession_code TEXT NOT NULL UNIQUE,
    artisan_id TEXT NOT NULL,
    artisan_name TEXT NOT NULL,
    artisan_location TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    subcategory TEXT NOT NULL DEFAULT '',
    price REAL NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0,
    prep_days INTEGER NOT NULL DEFAULT 7,
    state TEXT NOT NULL,
    region TEXT NOT NULL DEFAULT '',
    materials_json TEXT NOT NULL DEFAULT '[]',
    technique TEXT NOT NULL DEFAULT '',
    dimensions TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    story TEXT NOT NULL DEFAULT '',
    care_instructions TEXT NOT NULL DEFAULT '',
    tags_json TEXT NOT NULL DEFAULT '[]',
    images_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
    rating_avg REAL NOT NULL DEFAULT 0,
    review_count INTEGER NOT NULL DEFAULT 0,
    edit_history_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (artisan_id) REFERENCES artisans(id)
  );

  CREATE TABLE IF NOT EXISTS wishlists (
    customer_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (customer_id, product_id),
    FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    delivery_address TEXT NOT NULL,
    delivery_city TEXT NOT NULL,
    delivery_state TEXT NOT NULL,
    delivery_pin TEXT NOT NULL,
    items_json TEXT NOT NULL,
    subtotal REAL NOT NULL,
    delivery_fee REAL NOT NULL,
    total REAL NOT NULL,
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    razorpay_order_id TEXT,
    razorpay_payment_id TEXT,
    stage TEXT NOT NULL,
    stage_history_json TEXT NOT NULL,
    after_sales_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (customer_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS bulk_enquiries (
    id TEXT PRIMARY KEY,
    product_id TEXT,
    product_title TEXT NOT NULL,
    artisan_id TEXT NOT NULL,
    artisan_name TEXT NOT NULL,
    customer_id TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    target_unit_price REAL NOT NULL,
    required_date TEXT NOT NULL,
    customization_notes TEXT NOT NULL DEFAULT '',
    contact_phone TEXT NOT NULL,
    delivery_mode TEXT NOT NULL,
    delivery_city TEXT NOT NULL,
    delivery_state TEXT NOT NULL,
    delivery_pin TEXT NOT NULL,
    delivery_address TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL DEFAULT 'Unpaid',
    payment_type TEXT,
    utr_reference TEXT,
    billing_note TEXT,
    status TEXT NOT NULL,
    quoted_unit_price REAL,
    shipping_fee REAL,
    total_quoted REAL,
    advance_percent REAL,
    advance_amount REAL,
    est_dispatch_date TEXT,
    tracking_info TEXT,
    artisan_reply TEXT,
    decline_reason TEXT,
    stage_history_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (artisan_id) REFERENCES artisans(id),
    FOREIGN KEY (customer_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    customer_id TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (product_id) REFERENCES products(id),
    FOREIGN KEY (customer_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS raw_materials (
    id TEXT PRIMARY KEY,
    artisan_id TEXT,
    supplier_name TEXT NOT NULL,
    origin_state TEXT NOT NULL,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    unit TEXT NOT NULL,
    unit_price REAL NOT NULL,
    min_bulk_qty INTEGER NOT NULL,
    available_stock INTEGER NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS material_requests (
    id TEXT PRIMARY KEY,
    material_id TEXT NOT NULL,
    material_title TEXT NOT NULL,
    requester_id TEXT NOT NULL,
    requester_name TEXT NOT NULL,
    requester_email TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Requested',
    created_at TEXT NOT NULL,
    FOREIGN KEY (material_id) REFERENCES raw_materials(id),
    FOREIGN KEY (requester_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS access_requests (
    id TEXT PRIMARY KEY,
    artisan_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    studio_name TEXT NOT NULL,
    email TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
    admin_note TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (artisan_id) REFERENCES artisans(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    role_context TEXT NOT NULL,
    sender TEXT NOT NULL CHECK (sender IN ('user', 'assistant')),
    content TEXT NOT NULL,
    product_id TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS craft_assessments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    responses_json TEXT NOT NULL,
    recommendations_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS newsletter (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL
  );
`);

// Seed verified heritage cooperative raw material lots once (zero fake catalog products)
const matCount = db.prepare('SELECT COUNT(*) AS cnt FROM raw_materials').get() as { cnt: number };
if (matCount.cnt === 0) {
  const now = new Date().toISOString();
  const insertMat = db.prepare(`
    INSERT INTO raw_materials (id, artisan_id, supplier_name, origin_state, category, title, unit, unit_price, min_bulk_qty, available_stock, description, created_at)
    VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertMat.run(
    'mat_channapatna_halewood',
    'Cauvery Timber Guild Cooperative',
    'Karnataka',
    'Seasoned Timber',
    'Kiln-Seasoned Hale Ivory Wood Logs (Wrightia tinctoria)',
    'kg',
    185,
    25,
    800,
    'Naturally air-dried for 18 months for smooth lathe turning and non-toxic vegetable lac adhesion.',
    now
  );
  insertMat.run(
    'mat_kutch_indigo',
    'Bhujodi Natural Dye Collective',
    'Gujarat',
    'Natural Dyes & Lac',
    'Fermented Natural Indigo Cake & Madder Root Extract',
    'kg',
    1450,
    5,
    140,
    'Botanical indigo and rubia cordifolia dyes harvested without synthetic mordants.',
    now
  );
  insertMat.run(
    'mat_jaipur_quartz',
    'Amer Quartz & Mineral Mill',
    'Rajasthan',
    'Clays & Minerals',
    'Fine-Milled Quartz Frit & Multani Mitti Ceramic Blend',
    '25 kg sack',
    920,
    4,
    220,
    'Iron-free white quartz dough base calibrated for Jaipur Blue Pottery low-temperature firing.',
    now
  );
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
}

export const ADMIN_EMAIL = 'ananya.nayaka1212@gmail.com';

export function mapUserRow(row: Record<string, unknown>): UserAccount {
  const email = String(row.email || '');
  return {
    id: String(row.id),
    email,
    role: row.role === 'artisan' ? 'artisan' : 'customer',
    isAdmin: email.toLowerCase() === ADMIN_EMAIL,
    name: String(row.name || ''),
    preferredLang: (['en', 'kn', 'hi'].includes(String(row.preferred_lang)) ? row.preferred_lang : 'en') as Lang,
    phone: String(row.phone || ''),
    savedAddresses: safeJsonParse<SavedAddress[]>(String(row.saved_addresses_json || '[]'), []),
    background: String(row.background || ''),
    interests: safeJsonParse<string[]>(String(row.interests_json || '[]'), []),
    craftGoals: String(row.craft_goals || ''),
    createdAt: String(row.created_at),
  };
}

export function mapArtisanRow(row: Record<string, unknown>): ArtisanProfile {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    studioName: String(row.studio_name),
    ownerName: String(row.owner_name),
    email: String(row.email),
    phone: String(row.phone || ''),
    location: String(row.location || ''),
    state: String(row.state || 'Karnataka'),
    specialization: String(row.specialization || ''),
    bio: String(row.bio || ''),
    familyHeritage: String(row.family_heritage || ''),
    experienceYears: Number(row.experience_years || 0),
    monthlyCapacity: Number(row.monthly_capacity || 0),
    portraitUrl: String(row.portrait_url || ''),
    verified: Boolean(row.verified),
    readinessProgress: safeJsonParse(String(row.readiness_progress_json || ''), { completedStepIds: [], notes: '' }),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapProductRow(row: Record<string, unknown>): Product {
  return {
    id: String(row.id),
    accessionCode: String(row.accession_code),
    artisanId: String(row.artisan_id),
    artisanName: String(row.artisan_name),
    artisanLocation: String(row.artisan_location || ''),
    title: String(row.title),
    category: String(row.category),
    subcategory: String(row.subcategory || ''),
    price: Number(row.price),
    stock: Number(row.stock),
    prepDays: Number(row.prep_days),
    state: String(row.state),
    region: String(row.region || ''),
    materials: safeJsonParse<string[]>(String(row.materials_json || '[]'), []),
    technique: String(row.technique || ''),
    dimensions: String(row.dimensions || ''),
    description: String(row.description || ''),
    story: String(row.story || ''),
    careInstructions: String(row.care_instructions || ''),
    tags: safeJsonParse<string[]>(String(row.tags_json || '[]'), []),
    images: safeJsonParse<string[]>(String(row.images_json || '[]'), []),
    status: row.status === 'archived' ? 'archived' : 'active',
    ratingAvg: Number(row.rating_avg || 0),
    reviewCount: Number(row.review_count || 0),
    editHistory: safeJsonParse(String(row.edit_history_json || '[]'), []),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapOrderRow(row: Record<string, unknown>): Order {
  return {
    id: String(row.id),
    customerId: String(row.customer_id),
    customerName: String(row.customer_name),
    customerEmail: String(row.customer_email),
    customerPhone: String(row.customer_phone),
    deliveryAddress: String(row.delivery_address),
    deliveryCity: String(row.delivery_city),
    deliveryState: String(row.delivery_state),
    deliveryPin: String(row.delivery_pin),
    items: safeJsonParse(String(row.items_json || '[]'), []),
    subtotal: Number(row.subtotal),
    deliveryFee: Number(row.delivery_fee),
    total: Number(row.total),
    paymentMethod: row.payment_method === 'Razorpay' ? 'Razorpay' : 'Cash on Delivery',
    paymentStatus: (['Pending', 'Paid', 'Refunded'].includes(String(row.payment_status))
      ? row.payment_status
      : 'Pending') as Order['paymentStatus'],
    razorpayOrderId: row.razorpay_order_id ? String(row.razorpay_order_id) : undefined,
    razorpayPaymentId: row.razorpay_payment_id ? String(row.razorpay_payment_id) : undefined,
    stage: String(row.stage) as Order['stage'],
    stageHistory: safeJsonParse(String(row.stage_history_json || '[]'), []),
    afterSales: row.after_sales_json ? safeJsonParse(String(row.after_sales_json), null) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapBulkRow(row: Record<string, unknown>): BulkEnquiry {
  return {
    id: String(row.id),
    productId: row.product_id ? String(row.product_id) : undefined,
    productTitle: String(row.product_title),
    artisanId: String(row.artisan_id),
    artisanName: String(row.artisan_name),
    customerId: String(row.customer_id),
    customerName: String(row.customer_name),
    customerEmail: String(row.customer_email),
    quantity: Number(row.quantity),
    targetUnitPrice: Number(row.target_unit_price),
    requiredDate: String(row.required_date),
    customizationNotes: String(row.customization_notes || ''),
    contactPhone: String(row.contact_phone),
    deliveryMode: String(row.delivery_mode) as BulkEnquiry['deliveryMode'],
    deliveryCity: String(row.delivery_city),
    deliveryState: String(row.delivery_state),
    deliveryPin: String(row.delivery_pin),
    deliveryAddress: String(row.delivery_address),
    paymentMethod: String(row.payment_method) as BulkEnquiry['paymentMethod'],
    paymentStatus: String(row.payment_status || 'Unpaid') as BulkEnquiry['paymentStatus'],
    paymentType: row.payment_type ? (String(row.payment_type) as BulkEnquiry['paymentType']) : undefined,
    utrReference: row.utr_reference ? String(row.utr_reference) : undefined,
    billingNote: row.billing_note ? String(row.billing_note) : undefined,
    status: String(row.status) as BulkEnquiry['status'],
    quotedUnitPrice: row.quoted_unit_price != null ? Number(row.quoted_unit_price) : undefined,
    shippingFee: row.shipping_fee != null ? Number(row.shipping_fee) : undefined,
    totalQuoted: row.total_quoted != null ? Number(row.total_quoted) : undefined,
    advancePercent: row.advance_percent != null ? Number(row.advance_percent) : undefined,
    advanceAmount: row.advance_amount != null ? Number(row.advance_amount) : undefined,
    estDispatchDate: row.est_dispatch_date ? String(row.est_dispatch_date) : undefined,
    trackingInfo: row.tracking_info ? String(row.tracking_info) : undefined,
    artisanReply: row.artisan_reply ? String(row.artisan_reply) : undefined,
    declineReason: row.decline_reason ? String(row.decline_reason) : undefined,
    stageHistory: safeJsonParse(String(row.stage_history_json || '[]'), []),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapReviewRow(row: Record<string, unknown>): Review {
  return {
    id: String(row.id),
    productId: String(row.product_id),
    customerId: String(row.customer_id),
    customerName: String(row.customer_name),
    rating: Number(row.rating),
    comment: String(row.comment),
    createdAt: String(row.created_at),
  };
}

export function mapRawMaterialRow(row: Record<string, unknown>): RawMaterial {
  return {
    id: String(row.id),
    artisanId: row.artisan_id ? String(row.artisan_id) : undefined,
    supplierName: String(row.supplier_name),
    originState: String(row.origin_state),
    category: String(row.category),
    title: String(row.title),
    unit: String(row.unit),
    unitPrice: Number(row.unit_price),
    minBulkQty: Number(row.min_bulk_qty),
    availableStock: Number(row.available_stock),
    description: String(row.description || ''),
    createdAt: String(row.created_at),
  };
}

export function mapMaterialRequestRow(row: Record<string, unknown>): MaterialRequest {
  return {
    id: String(row.id),
    materialId: String(row.material_id),
    materialTitle: String(row.material_title),
    requesterId: String(row.requester_id),
    requesterName: String(row.requester_name),
    requesterEmail: String(row.requester_email),
    quantity: Number(row.quantity),
    notes: String(row.notes || ''),
    status: String(row.status),
    createdAt: String(row.created_at),
  };
}

export function mapAccessRequestRow(row: Record<string, unknown>): AccessRequest {
  return {
    id: String(row.id),
    artisanId: String(row.artisan_id),
    userId: String(row.user_id),
    studioName: String(row.studio_name),
    email: String(row.email),
    reason: String(row.reason),
    status: (['pending', 'approved', 'declined'].includes(String(row.status))
      ? row.status
      : 'pending') as AccessRequest['status'],
    adminNote: row.admin_note ? String(row.admin_note) : undefined,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapChatRow(row: Record<string, unknown>): ChatMessage {
  return {
    id: String(row.id),
    roleContext: (['customer', 'artisan', 'guest'].includes(String(row.role_context))
      ? row.role_context
      : 'guest') as ChatMessage['roleContext'],
    sender: row.sender === 'assistant' ? 'assistant' : 'user',
    content: String(row.content),
    productId: row.product_id ? String(row.product_id) : undefined,
    createdAt: String(row.created_at),
  };
}

export function mapAssessmentRow(row: Record<string, unknown>): CraftAssessmentRecord {
  return {
    id: String(row.id),
    responses: safeJsonParse(String(row.responses_json || '{}'), {
      interests: [],
      spaceOrPurpose: '',
      preferredMaterials: [],
      budgetTier: '',
      appreciationStyle: '',
    }),
    recommendations: safeJsonParse(String(row.recommendations_json || '[]'), []),
    createdAt: String(row.created_at),
  };
}

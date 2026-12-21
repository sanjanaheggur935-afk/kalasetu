import type { ArtisanProfile, UserAccount } from '../types.ts';

const STORAGE_KEY = 'kalasetu_local_accounts';

interface LocalAccount {
  user: UserAccount;
  passwordSalt: string;
  passwordHash: string;
  artisanProfile?: ArtisanProfile | null;
}

function bytesToHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function derivePassword(password: string, saltHex: string): Promise<string> {
  const salt = Uint8Array.from(saltHex.match(/.{1,2}/g)?.map((byte) => parseInt(byte, 16)) || []);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 120_000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return bytesToHex(bits);
}

function readAccounts(): LocalAccount[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as LocalAccount[];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: LocalAccount[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(accounts));
}

export function isBackendUnavailableError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    /could not reach|took too long|connection timed out|server is restarting|not found/i.test(message)
  );
}

export async function localRegister(params: {
  role: 'customer' | 'artisan';
  email: string;
  password: string;
  name: string;
  studioName?: string;
  location?: string;
  state?: string;
  specialization?: string;
}): Promise<{ user: UserAccount; artisanProfile?: ArtisanProfile | null }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const accounts = readAccounts();
  if (accounts.some((account) => account.user.email === cleanEmail && account.user.role === params.role)) {
    throw new Error(`A ${params.role} account with this email already exists locally. Please sign in instead.`);
  }

  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const passwordSalt = bytesToHex(saltBytes.buffer);
  const passwordHash = await derivePassword(params.password, passwordSalt);
  const now = new Date().toISOString();
  const user: UserAccount = {
    id: `local_${crypto.randomUUID()}`,
    email: cleanEmail,
    role: params.role,
    isAdmin: false,
    name: params.name.trim(),
    preferredLang: 'en',
    phone: '',
    savedAddresses: [],
    createdAt: now,
  };

  let artisanProfile: ArtisanProfile | null = null;
  if (params.role === 'artisan') {
    artisanProfile = {
      id: `local_art_${crypto.randomUUID()}`,
      userId: user.id,
      studioName: params.studioName?.trim() || `${user.name} Craft Studio`,
      ownerName: user.name,
      email: cleanEmail,
      phone: '',
      location: params.location?.trim() || 'Bengaluru',
      state: params.state?.trim() || 'Karnataka',
      specialization: params.specialization?.trim() || 'Traditional Indian Handicrafts',
      bio: 'Independent master craft workshop.',
      familyHeritage: '',
      experienceYears: 10,
      monthlyCapacity: 25,
      portraitUrl: '/src/assets/images/heritage_artisan_portrait_1797434443131.jpg',
      verified: false,
      readinessProgress: { completedStepIds: [], notes: '' },
      createdAt: now,
      updatedAt: now,
    };
  }

  accounts.push({ user, passwordSalt, passwordHash, artisanProfile });
  writeAccounts(accounts);
  return { user, artisanProfile };
}

export async function localLogin(params: {
  role: 'customer' | 'artisan';
  email: string;
  password: string;
}): Promise<{ user: UserAccount; artisanProfile?: ArtisanProfile | null }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const account = readAccounts().find(
    (entry) => entry.user.email === cleanEmail && entry.user.role === params.role
  );
  if (!account) {
    throw new Error('No local account found for this email and portal.');
  }
  const passwordHash = await derivePassword(params.password, account.passwordSalt);
  if (passwordHash !== account.passwordHash) {
    throw new Error('Invalid email or password for this portal.');
  }
  return { user: account.user, artisanProfile: account.artisanProfile };
}

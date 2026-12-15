export interface ConfigRecord {
  id: number;
  api_key: string;
  version: string;
  consent_type: 'opt-in' | 'opt-out';
  consent_lifetime: number;
  is_granular_policy: boolean;
  google_consent_mode_enabled: boolean;
  microsoft_consent_mode_enabled: boolean;
  bulk_consent: unknown;
  categories: unknown[];
  scripts: unknown[];
  translations: Record<string, Record<string, string>>;
  created_at: string;
  updated_at: string;
}

export type ConsentAction = 'accept_all' | 'deny' | 'update' | 'withdraw';

export interface ConsentRecord {
  id: number;
  api_key: string;
  visitor_id: string;
  preferences: unknown;
  action: ConsentAction;
  config_version: string;
  visitor_country: string | null;
  visitor_region: string | null;
  consent_policy: string | null;
  url: string | null;
  granular_metadata: unknown;
  consent_timestamp: string;
  created_at: string;
  updated_at: string;
}

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
  is_admin: boolean;
  created_at: string;
  updated_at: string;
}

export type CookieSettingData = Record<string, unknown>;

let nextConfigId = 1;
let nextConsentId = 1;
let nextUserId = 1;

const configs = new Map<number, ConfigRecord>();
const consents: ConsentRecord[] = [];
const users = new Map<number, UserRecord>();
const authTokens = new Map<string, number>();
let cookieSetting: CookieSettingData = {};

const encoder = new TextEncoder();
let runtimeFallbackKey: string | null = null;

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function getSigningSecret(envSecret?: string): string {
  const trimmed = envSecret?.trim();
  if (trimmed) return trimmed;
  if (!runtimeFallbackKey) {
    runtimeFallbackKey = randomHex(32);
  }
  return runtimeFallbackKey;
}

async function hmacSha256Hex(secret: string, message: string): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await globalThis.crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomHex(16);
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(salt),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  const hashHex = Array.from(new Uint8Array(derived), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${salt}:${hashHex}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: encoder.encode(salt),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  const actualHex = Array.from(new Uint8Array(derived), (b) => b.toString(16).padStart(2, '0')).join('');
  return timingSafeEqualStr(actualHex, expectedHex);
}

export async function createSignedCsrfToken(envAppKey?: string): Promise<string> {
  const nonce = randomHex(16);
  const sig = await hmacSha256Hex(getSigningSecret(envAppKey), nonce);
  return `${nonce}.${sig}`;
}

export function getDefaultConfigData(apiKey: string, version = '2.1.0') {
  return {
    api_key: apiKey,
    version: version || '2.1.0',
    consent_type: 'opt-in' as const,
    consent_lifetime: 365 * 24 * 60 * 60,
    is_granular_policy: true,
    google_consent_mode_enabled: true,
    microsoft_consent_mode_enabled: true,
    bulk_consent: {
      id: '',
      baseDomain: '',
      primary_domain: 'nordwerk.studio',
    },
    categories: ['necessary', 'performance', 'functional', 'advertising'],
    scripts: [
      {
        name: 'pixelcoda_shield_consent',
        category: 'necessary',
        provider: 'PixelCoda Shield',
        duration: '1 year',
      },
      {
        name: '_pc_metrics',
        category: 'performance',
        provider: 'Analytics',
        duration: '30 days',
      },
    ] as unknown[],
    translations: {
      en: {
        banner_message:
          'We use cookies to ensure essential site functionality and, with your consent, to analyze usage and improve your experience.',
        accept_all: 'Accept All',
        deny_all: 'Reject All',
        settings: 'Preferences',
        settings_title: 'Your Privacy Preferences',
        save: 'Save Selection',
        category_necessary: 'Necessary',
        category_performance: 'Analytics',
        category_functional: 'Functional',
        category_advertising: 'Marketing',
      },
      de: {
        banner_message:
          'Wir verwenden Cookies für den sicheren Betrieb unserer Website sowie – mit Ihrer Einwilligung – zur statistischen Auswertung und Verbesserung unseres Angebots.',
        accept_all: 'Alle akzeptieren',
        deny_all: 'Alle ablehnen',
        settings: 'Anpassen',
        settings_title: 'Ihre Privatsphäre-Einstellungen',
        save: 'Auswahl speichern',
        category_necessary: 'Notwendig',
        category_performance: 'Statistik',
        category_functional: 'Funktional',
        category_advertising: 'Marketing',
      },
    },
  };
}

// Seed default test configuration and sample consent audit entries
(function seedInitialData() {
  const now = new Date().toISOString();
  const defaults = getDefaultConfigData('test-api-key', '2.1.0');
  const id = nextConfigId++;
  configs.set(id, {
    id,
    ...defaults,
    created_at: now,
    updated_at: now,
  });

  consents.push(
    {
      id: nextConsentId++,
      api_key: 'test-api-key',
      visitor_id: 'v-demo-8f4a21c0',
      preferences: { necessary: true, performance: true, functional: true, advertising: false },
      action: 'update',
      config_version: '2.1.0',
      visitor_country: 'DE',
      visitor_region: 'EU',
      consent_policy: 'GDPR',
      url: 'https://nordwerk.studio/',
      granular_metadata: { source: 'pixelcoda-shield-v2' },
      consent_timestamp: now,
      created_at: now,
      updated_at: now,
    },
    {
      id: nextConsentId++,
      api_key: 'test-api-key',
      visitor_id: 'v-demo-3b19e7d2',
      preferences: { necessary: true, performance: true, functional: true, advertising: true },
      action: 'accept_all',
      config_version: '2.1.0',
      visitor_country: 'DE',
      visitor_region: 'EU',
      consent_policy: 'GDPR',
      url: 'https://nordwerk.studio/studio',
      granular_metadata: { source: 'pixelcoda-shield-v2' },
      consent_timestamp: now,
      created_at: now,
      updated_at: now,
    },
  );
})();

export function formatConfigResource(config: ConfigRecord) {
  return {
    id: config.id,
    api_key: config.api_key,
    version: config.version,
    consent_type: config.consent_type,
    consent_lifetime: config.consent_lifetime,
    is_granular_policy: Boolean(config.is_granular_policy),
    google_consent_mode_enabled: Boolean(config.google_consent_mode_enabled),
    microsoft_consent_mode_enabled: Boolean(config.microsoft_consent_mode_enabled),
    bulk_consent: config.bulk_consent,
    categories: config.categories,
    scripts: config.scripts,
    translations: config.translations,
    created_at: config.created_at,
    updated_at: config.updated_at,
  };
}

export function findConfigByApiKey(apiKey: string): ConfigRecord | undefined {
  for (const cfg of configs.values()) {
    if (cfg.api_key === apiKey) return cfg;
  }
  return undefined;
}

export function findOrCreateConfig(apiKey: string, version?: string | null): ConfigRecord {
  const existing = findConfigByApiKey(apiKey);
  const now = new Date().toISOString();

  if (!existing) {
    const defaults = getDefaultConfigData(apiKey, version || '2.1.0');
    const created: ConfigRecord = {
      id: nextConfigId++,
      ...defaults,
      created_at: now,
      updated_at: now,
    };
    configs.set(created.id, created);
    return created;
  }

  if (version && existing.version !== version) {
    existing.version = version;
    existing.updated_at = now;
  }

  return existing;
}

export function upsertConfig(payload: Partial<ConfigRecord> & { api_key: string }): { config: ConfigRecord; created: boolean } {
  const existing = findConfigByApiKey(payload.api_key);
  const now = new Date().toISOString();

  if (!existing) {
    const record: ConfigRecord = {
      id: nextConfigId++,
      api_key: payload.api_key,
      version: payload.version ?? '2.1.0',
      consent_type: payload.consent_type ?? 'opt-in',
      consent_lifetime: payload.consent_lifetime ?? 365 * 24 * 60 * 60,
      is_granular_policy: payload.is_granular_policy ?? false,
      google_consent_mode_enabled: payload.google_consent_mode_enabled ?? false,
      microsoft_consent_mode_enabled: payload.microsoft_consent_mode_enabled ?? false,
      bulk_consent: payload.bulk_consent ?? [],
      categories: payload.categories ?? [],
      scripts: payload.scripts ?? [],
      translations: payload.translations ?? {},
      created_at: now,
      updated_at: now,
    };
    configs.set(record.id, record);
    return { config: record, created: true };
  }

  if (payload.version !== undefined) existing.version = payload.version;
  if (payload.consent_type !== undefined) existing.consent_type = payload.consent_type;
  if (payload.consent_lifetime !== undefined) existing.consent_lifetime = payload.consent_lifetime;
  if (payload.is_granular_policy !== undefined) existing.is_granular_policy = payload.is_granular_policy;
  if (payload.google_consent_mode_enabled !== undefined) existing.google_consent_mode_enabled = payload.google_consent_mode_enabled;
  if (payload.microsoft_consent_mode_enabled !== undefined) existing.microsoft_consent_mode_enabled = payload.microsoft_consent_mode_enabled;
  if (payload.bulk_consent !== undefined) existing.bulk_consent = payload.bulk_consent;
  if (payload.categories !== undefined) existing.categories = payload.categories;
  if (payload.scripts !== undefined) existing.scripts = payload.scripts;
  if (payload.translations !== undefined) existing.translations = payload.translations;
  existing.updated_at = now;

  return { config: existing, created: false };
}

export function listConfigs(): ConfigRecord[] {
  return Array.from(configs.values());
}

export function findConfigById(id: number): ConfigRecord | undefined {
  return configs.get(id);
}

export function updateConfigById(id: number, payload: Partial<ConfigRecord>): ConfigRecord | undefined {
  const existing = configs.get(id);
  if (!existing) return undefined;

  if (payload.version !== undefined) existing.version = payload.version;
  if (payload.consent_type !== undefined) existing.consent_type = payload.consent_type;
  if (payload.consent_lifetime !== undefined) existing.consent_lifetime = payload.consent_lifetime;
  if (payload.is_granular_policy !== undefined) existing.is_granular_policy = payload.is_granular_policy;
  if (payload.google_consent_mode_enabled !== undefined) existing.google_consent_mode_enabled = payload.google_consent_mode_enabled;
  if (payload.microsoft_consent_mode_enabled !== undefined) existing.microsoft_consent_mode_enabled = payload.microsoft_consent_mode_enabled;
  if (payload.bulk_consent !== undefined) existing.bulk_consent = payload.bulk_consent;
  if (payload.categories !== undefined) existing.categories = payload.categories;
  if (payload.scripts !== undefined) existing.scripts = payload.scripts;
  if (payload.translations !== undefined) existing.translations = payload.translations;
  existing.updated_at = new Date().toISOString();

  return existing;
}

export function deleteConfigById(id: number): boolean {
  return configs.delete(id);
}

export function createConsent(data: {
  api_key: string;
  visitor_id?: string | null;
  preferences: unknown;
  action: ConsentAction;
  config_version?: string | null;
  visitor_country?: string | null;
  visitor_region?: string | null;
  consent_policy?: string | null;
  url?: string | null;
  granular_metadata?: unknown;
}): ConsentRecord {
  const now = new Date().toISOString();
  const record: ConsentRecord = {
    id: nextConsentId++,
    api_key: data.api_key,
    visitor_id: data.visitor_id || `v-${globalThis.crypto.randomUUID()}`,
    preferences: data.preferences,
    action: data.action,
    config_version: data.config_version || '2.1.0',
    visitor_country: data.visitor_country ?? null,
    visitor_region: data.visitor_region ?? null,
    consent_policy: data.consent_policy ?? null,
    url: data.url ?? null,
    granular_metadata: data.granular_metadata ?? null,
    consent_timestamp: now,
    created_at: now,
    updated_at: now,
  };
  consents.push(record);
  return record;
}

export function getLatestConsentByVisitor(apiKey: string, visitorId: string): ConsentRecord | undefined {
  for (let i = consents.length - 1; i >= 0; i--) {
    const c = consents[i];
    if (c.api_key === apiKey && c.visitor_id === visitorId) {
      return c;
    }
  }
  return undefined;
}

export function deleteConsentsByVisitor(apiKey: string, visitorId: string): number {
  let count = 0;
  for (let i = consents.length - 1; i >= 0; i--) {
    if (consents[i].api_key === apiKey && consents[i].visitor_id === visitorId) {
      consents.splice(i, 1);
      count++;
    }
  }
  return count;
}

export function paginateConsents(page = 1, apiKey?: string) {
  const perPage = 20;
  const filtered = (apiKey ? consents.filter((c) => c.api_key === apiKey) : [...consents]).sort(
    (a, b) => new Date(b.consent_timestamp).getTime() - new Date(a.consent_timestamp).getTime(),
  );
  const total = filtered.length;
  const lastPage = Math.max(1, Math.ceil(total / perPage));
  const currentPage = Math.max(1, page);
  const offset = (currentPage - 1) * perPage;
  const data = filtered.slice(offset, offset + perPage);

  return {
    current_page: currentPage,
    data,
    last_page: lastPage,
    per_page: perPage,
    total,
  };
}

export function findConsentById(id: number): ConsentRecord | undefined {
  return consents.find((c) => c.id === id);
}

export function findUserByEmail(email: string): UserRecord | undefined {
  for (const user of users.values()) {
    if (user.email.toLowerCase() === email.toLowerCase()) return user;
  }
  return undefined;
}

export async function createUser(
  name: string,
  email: string,
  password: string,
  envAppKey?: string,
): Promise<{ user: UserRecord; token: string }> {
  const now = new Date().toISOString();
  const user: UserRecord = {
    id: nextUserId++,
    name,
    email,
    passwordHash: await hashPassword(password),
    is_admin: false,
    created_at: now,
    updated_at: now,
  };
  users.set(user.id, user);
  const token = await createTokenForUser(user.id, envAppKey);
  return { user, token };
}

export async function verifyUserCredentials(
  email: string,
  password: string,
  envAppKey?: string,
): Promise<{ user: UserRecord; token: string } | null> {
  const user = findUserByEmail(email);
  if (!user) return null;
  if (!(await verifyPassword(password, user.passwordHash))) return null;
  const token = await createTokenForUser(user.id, envAppKey);
  return { user, token };
}

export async function createTokenForUser(userId: number, envAppKey?: string): Promise<string> {
  const nonce = randomHex(16);
  const payload = `${userId}.${nonce}`;
  const sig = await hmacSha256Hex(getSigningSecret(envAppKey), payload);
  const token = `${payload}.${sig}`;
  authTokens.set(token, userId);
  return token;
}

export async function getUserByToken(token: string, envAppKey?: string): Promise<UserRecord | undefined> {
  const parts = token.split('.');
  if (parts.length !== 3) return undefined;
  const [userIdPart, nonce, sig] = parts;
  const expectedSig = await hmacSha256Hex(getSigningSecret(envAppKey), `${userIdPart}.${nonce}`);
  if (!timingSafeEqualStr(sig, expectedSig)) {
    return undefined;
  }
  const userId = authTokens.get(token);
  if (!userId) return undefined;
  return users.get(userId);
}

export function sanitizeUser(user: UserRecord) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    is_admin: user.is_admin,
    created_at: user.created_at,
    updated_at: user.updated_at,
  };
}

export function getCookieSetting(): CookieSettingData {
  return cookieSetting;
}

export function setCookieSetting(settings: CookieSettingData): CookieSettingData {
  cookieSetting = settings;
  return cookieSetting;
}

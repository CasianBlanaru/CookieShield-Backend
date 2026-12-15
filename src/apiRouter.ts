import {
  ConfigRecord,
  ConsentAction,
  createConsent,
  createSignedCsrfToken,
  createUser,
  deleteConfigById,
  deleteConsentsByVisitor,
  findConfigById,
  findConsentById,
  findOrCreateConfig,
  findUserByEmail,
  formatConfigResource,
  getCookieSetting,
  getLatestConsentByVisitor,
  getUserByToken,
  listConfigs,
  paginateConsents,
  sanitizeUser,
  setCookieSetting,
  updateConfigById,
  upsertConfig,
  verifyUserCredentials,
} from './store.js';

const allowedOrigins = new Set([
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:8080',
  'https://cookie-shield.vercel.app',
  'https://cookie-shield-nine.vercel.app',
  'https://cookie-shield-7lauglqq1-casianus-projects-f4ba8bd9.vercel.app',
  'https://cookie-shield-3lzvtex0u-casianus-projects-f4ba8bd9.vercel.app',
]);

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const isAllowed =
    typeof origin === 'string' &&
    (allowedOrigins.has(origin) ||
      (origin.startsWith('https://cookie-shield') && origin.includes('.vercel.app')) ||
      origin.endsWith('.pages.dev') ||
      origin.startsWith('http://localhost'));

  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'X-CSRF-TOKEN, Content-Type, Authorization, X-Requested-With, X-XSRF-TOKEN, Accept, Origin',
    'Access-Control-Max-Age': '86400',
  };

  if (isAllowed && origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  } else {
    headers['Access-Control-Allow-Origin'] = '*';
    headers['Access-Control-Allow-Credentials'] = 'false';
  }

  return headers;
}

function jsonResponse(
  data: unknown,
  status = 200,
  corsHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders,
    },
  });
}

function validationError(
  errors: Record<string, string[]>,
  corsHeaders: Record<string, string>,
): Response {
  const firstError = Object.values(errors)[0]?.[0] ?? 'The given data was invalid.';
  return jsonResponse({ message: firstError, errors }, 422, corsHeaders);
}

async function parseBody(request: Request): Promise<Record<string, unknown>> {
  if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') {
    return {};
  }
  const contentType = (request.headers.get('content-type') || '').toLowerCase();
  try {
    if (contentType.includes('application/x-www-form-urlencoded')) {
      const text = await request.text();
      return Object.fromEntries(new URLSearchParams(text).entries());
    }
    const text = await request.text();
    if (!text.trim()) return {};
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const validActions = new Set<ConsentAction>(['accept_all', 'deny', 'update', 'withdraw']);
const allowedCategories = new Set(['necessary', 'performance', 'functional', 'advertising']);
const allowedAnimations = new Set(['none', 'fade', 'slide', 'bounce']);

function handleGetConfig(url: URL, corsHeaders: Record<string, string>): Response {
  const apiKey = (url.searchParams.get('apiKey') || '').trim();
  if (!apiKey) {
    return validationError({ apiKey: ['The apiKey field is required.'] }, corsHeaders);
  }
  const vParam = (url.searchParams.get('v') || '').trim();
  const config = findOrCreateConfig(apiKey, vParam || null);
  return jsonResponse({ data: formatConfigResource(config) }, 200, corsHeaders);
}

function handleStoreConfig(body: Record<string, unknown>, corsHeaders: Record<string, string>): Response {
  const errors: Record<string, string[]> = {};

  if (typeof body.api_key !== 'string' || !body.api_key.trim()) {
    errors.api_key = ['The api key field is required.'];
  }
  if (
    body.consent_type !== undefined &&
    body.consent_type !== null &&
    !['opt-in', 'opt-out'].includes(String(body.consent_type))
  ) {
    errors.consent_type = ['The selected consent type is invalid.'];
  }
  if (
    body.consent_lifetime !== undefined &&
    body.consent_lifetime !== null &&
    !Number.isInteger(Number(body.consent_lifetime))
  ) {
    errors.consent_lifetime = ['The consent lifetime must be an integer.'];
  }
  if (Object.keys(errors).length > 0) {
    return validationError(errors, corsHeaders);
  }

  const payload: Partial<ConfigRecord> & { api_key: string } = {
    api_key: String(body.api_key),
    version: typeof body.version === 'string' ? body.version : undefined,
    consent_type:
      body.consent_type === 'opt-in' || body.consent_type === 'opt-out' ? body.consent_type : undefined,
    consent_lifetime:
      body.consent_lifetime !== undefined && body.consent_lifetime !== null
        ? Number(body.consent_lifetime)
        : undefined,
    is_granular_policy: body.is_granular_policy !== undefined ? Boolean(body.is_granular_policy) : undefined,
    google_consent_mode_enabled:
      body.google_consent_mode_enabled !== undefined ? Boolean(body.google_consent_mode_enabled) : undefined,
    microsoft_consent_mode_enabled:
      body.microsoft_consent_mode_enabled !== undefined ? Boolean(body.microsoft_consent_mode_enabled) : undefined,
    bulk_consent: body.bulk_consent,
    categories: Array.isArray(body.categories) ? body.categories : undefined,
    scripts: Array.isArray(body.scripts) ? body.scripts : undefined,
    translations:
      body.translations && typeof body.translations === 'object'
        ? (body.translations as Record<string, Record<string, string>>)
        : undefined,
  };

  const { config, created } = upsertConfig(payload);
  return jsonResponse({ data: formatConfigResource(config) }, created ? 201 : 200, corsHeaders);
}

function handleStoreConsent(body: Record<string, unknown>, corsHeaders: Record<string, string>): Response {
  const errors: Record<string, string[]> = {};

  if (typeof body.api_key !== 'string' || !body.api_key.trim()) {
    errors.api_key = ['The api key field is required.'];
  }
  if (body.preferences === undefined || body.preferences === null || typeof body.preferences !== 'object') {
    errors.preferences = ['The preferences field is required and must be an array or object.'];
  }
  if (typeof body.action !== 'string' || !validActions.has(body.action as ConsentAction)) {
    errors.action = ['The selected action is invalid.'];
  }
  if (Object.keys(errors).length > 0) {
    return validationError(errors, corsHeaders);
  }

  const record = createConsent({
    api_key: String(body.api_key),
    visitor_id: typeof body.visitor_id === 'string' && body.visitor_id.trim() ? body.visitor_id : null,
    preferences: body.preferences,
    action: body.action as ConsentAction,
    config_version: typeof body.config_version === 'string' ? body.config_version : '2.1.0',
    visitor_country: typeof body.visitor_country === 'string' ? body.visitor_country : null,
    visitor_region: typeof body.visitor_region === 'string' ? body.visitor_region : null,
    consent_policy: typeof body.consent_policy === 'string' ? body.consent_policy : null,
    url: typeof body.url === 'string' ? body.url : null,
    granular_metadata: body.granular_metadata ?? null,
  });

  return jsonResponse(
    {
      message: 'Consent saved successfully',
      visitor_id: record.visitor_id,
    },
    201,
    corsHeaders,
  );
}

async function handleLogin(
  body: Record<string, unknown>,
  envAppKey: string | undefined,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const { email, password } = body;
  const errors: Record<string, string[]> = {};
  if (typeof email !== 'string' || !email.includes('@')) {
    errors.email = ['The email field must be a valid email address.'];
  }
  if (typeof password !== 'string' || !password) {
    errors.password = ['The password field is required.'];
  }
  if (Object.keys(errors).length > 0) {
    return validationError(errors, corsHeaders);
  }

  const result = await verifyUserCredentials(String(email), String(password), envAppKey);
  if (!result) {
    return jsonResponse({ error: 'Invalid credentials' }, 401, corsHeaders);
  }

  return jsonResponse({ token: result.token, user: sanitizeUser(result.user) }, 200, corsHeaders);
}

async function handleRegister(
  body: Record<string, unknown>,
  envAppKey: string | undefined,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const { name, email, password, password_confirmation } = body;
  const errors: Record<string, string[]> = {};

  if (typeof name !== 'string' || !name.trim() || name.length > 255) {
    errors.name = ['The name field is required.'];
  }
  if (typeof email !== 'string' || !email.includes('@') || email.length > 255) {
    errors.email = ['The email field must be a valid email address.'];
  } else if (findUserByEmail(email)) {
    errors.email = ['The email has already been taken.'];
  }
  if (typeof password !== 'string' || password.length < 8) {
    errors.password = ['The password field must be at least 8 characters.'];
  } else if (password_confirmation !== undefined && password !== password_confirmation) {
    errors.password = ['The password field confirmation does not match.'];
  }

  if (Object.keys(errors).length > 0) {
    return validationError(errors, corsHeaders);
  }

  const { user, token } = await createUser(String(name).trim(), String(email).trim(), String(password), envAppKey);
  return jsonResponse(
    {
      message: 'User registered successfully',
      user: sanitizeUser(user),
      token,
    },
    201,
    corsHeaders,
  );
}

function handleUpdateCookieSettings(body: Record<string, unknown>, corsHeaders: Record<string, string>): Response {
  const errors: Record<string, string[]> = {};
  const requiredStrings = [
    'bannerMessage',
    'acceptAllLabel',
    'denyAllLabel',
    'settingsLabel',
    'saveLabel',
    'bannerBgColor',
    'bannerTextColor',
    'buttonBgColor',
    'buttonTextColor',
  ];
  for (const field of requiredStrings) {
    if (typeof body[field] !== 'string' || !(body[field] as string).trim()) {
      errors[field] = [`The ${field} field is required.`];
    }
  }
  if (!Number.isInteger(Number(body.consentLifetime)) || Number(body.consentLifetime) < 0) {
    errors.consentLifetime = ['The consentLifetime field must be a non-negative integer.'];
  }
  if (!Array.isArray(body.categories)) {
    errors.categories = ['The categories field must be an array.'];
  } else if (body.categories.some((c: unknown) => typeof c !== 'string' || !allowedCategories.has(c))) {
    errors.categories = ['One or more selected categories are invalid.'];
  }
  if (!['top', 'bottom'].includes(String(body.bannerPosition))) {
    errors.bannerPosition = ['The bannerPosition field must be top or bottom.'];
  }
  if (
    body.bannerAnimation !== undefined &&
    body.bannerAnimation !== null &&
    !allowedAnimations.has(String(body.bannerAnimation))
  ) {
    errors.bannerAnimation = ['The bannerAnimation field is invalid.'];
  }

  if (Object.keys(errors).length > 0) {
    return validationError(errors, corsHeaders);
  }

  const saved = setCookieSetting({
    bannerMessage: body.bannerMessage,
    acceptAllLabel: body.acceptAllLabel,
    denyAllLabel: body.denyAllLabel,
    settingsLabel: body.settingsLabel,
    saveLabel: body.saveLabel,
    consentLifetime: Number(body.consentLifetime),
    categories: body.categories,
    bannerPosition: body.bannerPosition,
    bannerBgColor: body.bannerBgColor,
    bannerTextColor: body.bannerTextColor,
    buttonBgColor: body.buttonBgColor,
    buttonTextColor: body.buttonTextColor,
    forcedLang: body.forcedLang ?? null,
    translations: body.translations ?? null,
    fontFamily: body.fontFamily ?? null,
    buttonBorderRadius: body.buttonBorderRadius ?? null,
    bannerAnimation: body.bannerAnimation ?? null,
  });

  return jsonResponse({ message: 'Settings saved', settings: saved }, 200, corsHeaders);
}

export async function handleApiRequest(
  request: Request,
  env?: Record<string, unknown>,
): Promise<Response> {
  const origin = request.headers.get('origin');
  const corsHeaders = buildCorsHeaders(origin);

  if (request.method === 'OPTIONS') {
    return new Response('', { status: 200, headers: corsHeaders });
  }

  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();
  const envAppKey = typeof env?.APP_KEY === 'string' ? env.APP_KEY : undefined;

  if (pathname === '/up' && method === 'GET') {
    return jsonResponse({ status: 'ok' }, 200, corsHeaders);
  }

  if (pathname === '/api/test' && method === 'GET') {
    return jsonResponse(
      {
        message: 'API funktioniert!',
        status: 'ok',
        service: 'PixelCoda Shield Backend',
        version: '2.1.0',
      },
      200,
      corsHeaders,
    );
  }

  if ((pathname === '/api/location' || pathname === '/api/prod/location') && method === 'GET') {
    const cfCountry = request.headers.get('cf-ipcountry');
    return jsonResponse(
      {
        country: cfCountry && cfCountry !== 'XX' ? cfCountry : 'DE',
        region: 'EU',
      },
      200,
      corsHeaders,
    );
  }

  if (pathname === '/api/csrf-token' && method === 'GET') {
    return jsonResponse({ token: await createSignedCsrfToken(envAppKey) }, 200, corsHeaders);
  }

  const body = await parseBody(request);

  // Config endpoints
  if ((pathname === '/api/config' || pathname === '/api/prod/config.json') && method === 'GET') {
    return handleGetConfig(url, corsHeaders);
  }
  if ((pathname === '/api/config' || pathname === '/api/prod/config') && method === 'POST') {
    return handleStoreConfig(body, corsHeaders);
  }

  // Consent endpoints
  if ((pathname === '/api/consent' || pathname === '/api/prod/consent') && method === 'POST') {
    return handleStoreConsent(body, corsHeaders);
  }

  const prodConsentMatch = pathname.match(/^\/api\/prod\/consent\/([^/]+)$/);
  if (prodConsentMatch) {
    const visitorId = decodeURIComponent(prodConsentMatch[1]);
    if (method === 'GET') {
      const apiKey = (url.searchParams.get('apiKey') || '').trim();
      if (!apiKey) {
        return validationError({ apiKey: ['The apiKey field is required.'] }, corsHeaders);
      }
      const consent = getLatestConsentByVisitor(apiKey, visitorId);
      if (!consent) {
        return jsonResponse({ error: 'No consent found for this visitor' }, 404, corsHeaders);
      }
      return jsonResponse(consent, 200, corsHeaders);
    }
    if (method === 'DELETE') {
      const rawKey = url.searchParams.get('apiKey') ?? body.apiKey;
      const apiKey = typeof rawKey === 'string' ? rawKey.trim() : '';
      if (!apiKey) {
        return validationError({ apiKey: ['The apiKey field is required.'] }, corsHeaders);
      }
      const count = deleteConsentsByVisitor(apiKey, visitorId);
      return jsonResponse(
        { message: 'Visitor consents deleted successfully', count },
        200,
        corsHeaders,
      );
    }
  }

  // Admin config endpoints
  if (pathname === '/api/admin/configs' && method === 'GET') {
    return jsonResponse({ data: listConfigs().map(formatConfigResource) }, 200, corsHeaders);
  }

  const adminConfigMatch = pathname.match(/^\/api\/admin\/configs\/([^/]+)$/);
  if (adminConfigMatch) {
    const id = Number(adminConfigMatch[1]);
    if (method === 'GET') {
      const config = Number.isInteger(id) ? findConfigById(id) : undefined;
      if (!config) {
        return jsonResponse({ message: 'No query results for model [Config].' }, 404, corsHeaders);
      }
      return jsonResponse({ data: formatConfigResource(config) }, 200, corsHeaders);
    }
    if (method === 'PUT') {
      const existing = Number.isInteger(id) ? findConfigById(id) : undefined;
      if (!existing) {
        return jsonResponse({ message: 'No query results for model [Config].' }, 404, corsHeaders);
      }
      if (
        body.consent_type !== undefined &&
        body.consent_type !== null &&
        !['opt-in', 'opt-out'].includes(String(body.consent_type))
      ) {
        return validationError({ consent_type: ['The selected consent type is invalid.'] }, corsHeaders);
      }
      const updated = updateConfigById(id, {
        version: typeof body.version === 'string' ? body.version : undefined,
        consent_type:
          body.consent_type === 'opt-in' || body.consent_type === 'opt-out' ? body.consent_type : undefined,
        consent_lifetime: body.consent_lifetime !== undefined ? Number(body.consent_lifetime) : undefined,
        is_granular_policy: body.is_granular_policy !== undefined ? Boolean(body.is_granular_policy) : undefined,
        google_consent_mode_enabled:
          body.google_consent_mode_enabled !== undefined ? Boolean(body.google_consent_mode_enabled) : undefined,
        microsoft_consent_mode_enabled:
          body.microsoft_consent_mode_enabled !== undefined ? Boolean(body.microsoft_consent_mode_enabled) : undefined,
        bulk_consent: body.bulk_consent,
        categories: Array.isArray(body.categories) ? body.categories : undefined,
        scripts: Array.isArray(body.scripts) ? body.scripts : undefined,
        translations:
          body.translations && typeof body.translations === 'object'
            ? (body.translations as Record<string, Record<string, string>>)
            : undefined,
      });
      return jsonResponse({ data: formatConfigResource(updated!) }, 200, corsHeaders);
    }
    if (method === 'DELETE') {
      if (!Number.isInteger(id) || !deleteConfigById(id)) {
        return jsonResponse({ message: 'No query results for model [Config].' }, 404, corsHeaders);
      }
      return jsonResponse({ message: 'Configuration deleted successfully' }, 200, corsHeaders);
    }
  }

  // Admin consent endpoints
  if (pathname === '/api/admin/consents' && method === 'GET') {
    const page = Number(url.searchParams.get('page')) || 1;
    return jsonResponse(paginateConsents(page), 200, corsHeaders);
  }

  const adminConsentByKeyMatch = pathname.match(/^\/api\/admin\/consents\/api-key\/([^/]+)$/);
  if (adminConsentByKeyMatch && method === 'GET') {
    const apiKey = decodeURIComponent(adminConsentByKeyMatch[1]);
    const page = Number(url.searchParams.get('page')) || 1;
    return jsonResponse(paginateConsents(page, apiKey), 200, corsHeaders);
  }

  const adminConsentByIdMatch = pathname.match(/^\/api\/admin\/consents\/([^/]+)$/);
  if (adminConsentByIdMatch && method === 'GET') {
    const id = Number(adminConsentByIdMatch[1]);
    const consent = Number.isInteger(id) ? findConsentById(id) : undefined;
    if (!consent) {
      return jsonResponse({ message: 'No query results for model [Consent].' }, 404, corsHeaders);
    }
    return jsonResponse(consent, 200, corsHeaders);
  }

  // Auth & cookie settings
  if (pathname === '/api/login' && method === 'POST') {
    return handleLogin(body, envAppKey, corsHeaders);
  }
  if (pathname === '/api/register' && method === 'POST') {
    return handleRegister(body, envAppKey, corsHeaders);
  }

  if (pathname === '/api/cookie-settings') {
    const authHeader = request.headers.get('authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return jsonResponse({ message: 'Unauthenticated.' }, 401, corsHeaders);
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const user = await getUserByToken(token, envAppKey);
    if (!user) {
      return jsonResponse({ message: 'Unauthenticated.' }, 401, corsHeaders);
    }
    if (method === 'GET') return jsonResponse(getCookieSetting(), 200, corsHeaders);
    if (method === 'POST') return handleUpdateCookieSettings(body, corsHeaders);
  }

  // Proxy compatibility routes
  if (pathname.startsWith('/api/proxy/')) {
    let subPath = pathname.slice('/api/proxy/'.length).toLowerCase();
    if (subPath.startsWith('api/')) {
      subPath = subPath.slice(4);
    }
    if (subPath === 'register' && method === 'POST') return handleRegister(body, envAppKey, corsHeaders);
    if (subPath === 'login' && method === 'POST') return handleLogin(body, envAppKey, corsHeaders);
    if (subPath === 'cookie-settings') {
      if (method === 'GET') return jsonResponse(getCookieSetting(), 200, corsHeaders);
      if (method === 'POST') return handleUpdateCookieSettings(body, corsHeaders);
    }
    return jsonResponse({ error: `Route not found: ${subPath}` }, 404, corsHeaders);
  }

  return jsonResponse({ error: `Route not found: ${pathname}` }, 404, corsHeaders);
}

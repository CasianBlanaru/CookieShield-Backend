import express, { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import {
  ConfigRecord,
  ConsentAction,
  createConsent,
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
} from './src/store.js';

const publicDir = path.resolve(process.cwd(), 'public');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// CORS middleware ported from App\Http\Middleware\CorsMiddleware
const allowedOrigins = new Set([
  'http://localhost:3000',
  'http://localhost:3001',
  'http://localhost:8080',
  'https://cookie-shield.vercel.app',
  'https://cookie-shield-nine.vercel.app',
  'https://cookie-shield-7lauglqq1-casianus-projects-f4ba8bd9.vercel.app',
  'https://cookie-shield-3lzvtex0u-casianus-projects-f4ba8bd9.vercel.app',
]);

app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  const isAllowed =
    typeof origin === 'string' &&
    (allowedOrigins.has(origin) ||
      (origin.startsWith('https://cookie-shield') && origin.includes('.vercel.app')) ||
      origin.startsWith('http://localhost'));

  if (isAllowed && origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Credentials', 'false');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-TOKEN, Content-Type, Authorization, X-Requested-With, X-XSRF-TOKEN, Accept, Origin',
  );
  res.setHeader('Access-Control-Max-Age', '86400');

  if (req.method === 'OPTIONS') {
    res.status(200).send('');
    return;
  }

  next();
});

function validationError(res: Response, errors: Record<string, string[]>) {
  const firstError = Object.values(errors)[0]?.[0] ?? 'The given data was invalid.';
  res.status(422).json({
    message: firstError,
    errors,
  });
}

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ message: 'Unauthenticated.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const user = getUserByToken(token);
  if (!user) {
    res.status(401).json({ message: 'Unauthenticated.' });
    return;
  }
  next();
}

// --- Web & Health Routes ---
app.get('/', (_req: Request, res: Response) => {
  res.sendFile(path.join(publicDir, 'index.html'));
});

app.get('/up', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

app.get('/api/test', (_req: Request, res: Response) => {
  res.json({ message: 'API funktioniert!', status: 'ok', service: 'PixelCoda Shield Backend', version: '2.1.0' });
});

app.get('/api/location', (_req: Request, res: Response) => {
  res.json({ country: 'DE', region: 'EU' });
});

app.get('/api/prod/location', (_req: Request, res: Response) => {
  res.json({ country: 'DE', region: 'EU' });
});

app.get('/api/csrf-token', (_req: Request, res: Response) => {
  res.json({ token: crypto.randomBytes(20).toString('hex') });
});

// --- Config Routes ---
function handleGetConfig(req: Request, res: Response) {
  const apiKey = typeof req.query.apiKey === 'string' ? req.query.apiKey.trim() : '';
  if (!apiKey) {
    validationError(res, { apiKey: ['The apiKey field is required.'] });
    return;
  }
  const version = typeof req.query.v === 'string' && req.query.v.trim() ? req.query.v.trim() : null;
  const config = findOrCreateConfig(apiKey, version);
  res.json({ data: formatConfigResource(config) });
}

function handleStoreConfig(req: Request, res: Response) {
  const body = req.body ?? {};
  const errors: Record<string, string[]> = {};

  if (typeof body.api_key !== 'string' || !body.api_key.trim()) {
    errors.api_key = ['The api key field is required.'];
  }
  if (body.consent_type !== undefined && body.consent_type !== null && !['opt-in', 'opt-out'].includes(body.consent_type)) {
    errors.consent_type = ['The selected consent type is invalid.'];
  }
  if (body.consent_lifetime !== undefined && body.consent_lifetime !== null && !Number.isInteger(Number(body.consent_lifetime))) {
    errors.consent_lifetime = ['The consent lifetime must be an integer.'];
  }
  if (Object.keys(errors).length > 0) {
    validationError(res, errors);
    return;
  }

  const payload: Partial<ConfigRecord> & { api_key: string } = {
    api_key: String(body.api_key),
    version: body.version ?? undefined,
    consent_type: body.consent_type ?? undefined,
    consent_lifetime: body.consent_lifetime !== undefined && body.consent_lifetime !== null ? Number(body.consent_lifetime) : undefined,
    is_granular_policy: body.is_granular_policy !== undefined ? Boolean(body.is_granular_policy) : undefined,
    google_consent_mode_enabled: body.google_consent_mode_enabled !== undefined ? Boolean(body.google_consent_mode_enabled) : undefined,
    microsoft_consent_mode_enabled: body.microsoft_consent_mode_enabled !== undefined ? Boolean(body.microsoft_consent_mode_enabled) : undefined,
    bulk_consent: body.bulk_consent,
    categories: body.categories,
    scripts: body.scripts,
    translations: body.translations,
  };

  const { config, created } = upsertConfig(payload);
  res.status(created ? 201 : 200).json({ data: formatConfigResource(config) });
}

app.get('/api/config', handleGetConfig);
app.post('/api/config', handleStoreConfig);
app.get('/api/prod/config.json', handleGetConfig);
app.post('/api/prod/config', handleStoreConfig);

// --- Consent Routes ---
const validActions: ConsentAction[] = ['accept_all', 'deny', 'update', 'withdraw'];

function handleStoreConsent(req: Request, res: Response) {
  const body = req.body ?? {};
  const errors: Record<string, string[]> = {};

  if (typeof body.api_key !== 'string' || !body.api_key.trim()) {
    errors.api_key = ['The api key field is required.'];
  }
  if (body.preferences === undefined || body.preferences === null || typeof body.preferences !== 'object') {
    errors.preferences = ['The preferences field is required and must be an array or object.'];
  }
  if (!validActions.includes(body.action)) {
    errors.action = ['The selected action is invalid.'];
  }
  if (Object.keys(errors).length > 0) {
    validationError(res, errors);
    return;
  }

  const record = createConsent({
    api_key: body.api_key,
    visitor_id: typeof body.visitor_id === 'string' && body.visitor_id.trim() ? body.visitor_id : null,
    preferences: body.preferences,
    action: body.action,
    config_version: typeof body.config_version === 'string' ? body.config_version : '1.0.0',
    visitor_country: typeof body.visitor_country === 'string' ? body.visitor_country : null,
    visitor_region: typeof body.visitor_region === 'string' ? body.visitor_region : null,
    consent_policy: typeof body.consent_policy === 'string' ? body.consent_policy : null,
    url: typeof body.url === 'string' ? body.url : null,
    granular_metadata: body.granular_metadata ?? null,
  });

  res.status(201).json({
    message: 'Consent saved successfully',
    visitor_id: record.visitor_id,
  });
}

app.post('/api/consent', handleStoreConsent);
app.post('/api/prod/consent', handleStoreConsent);

app.get('/api/prod/consent/:visitorId', (req: Request, res: Response) => {
  const apiKey = typeof req.query.apiKey === 'string' ? req.query.apiKey.trim() : '';
  if (!apiKey) {
    validationError(res, { apiKey: ['The apiKey field is required.'] });
    return;
  }

  const consent = getLatestConsentByVisitor(apiKey, String(req.params.visitorId));
  if (!consent) {
    res.status(404).json({ error: 'No consent found for this visitor' });
    return;
  }

  res.json(consent);
});

app.delete('/api/prod/consent/:visitorId', (req: Request, res: Response) => {
  const apiKeyRaw = req.query.apiKey ?? req.body?.apiKey;
  const apiKey = typeof apiKeyRaw === 'string' ? apiKeyRaw.trim() : '';
  if (!apiKey) {
    validationError(res, { apiKey: ['The apiKey field is required.'] });
    return;
  }

  const count = deleteConsentsByVisitor(apiKey, String(req.params.visitorId));
  res.json({
    message: 'Visitor consents deleted successfully',
    count,
  });
});

// --- Admin Routes ---
app.get('/api/admin/configs', (_req: Request, res: Response) => {
  res.json({ data: listConfigs().map(formatConfigResource) });
});

app.get('/api/admin/configs/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const config = Number.isInteger(id) ? findConfigById(id) : undefined;
  if (!config) {
    res.status(404).json({ message: 'No query results for model [Config].' });
    return;
  }
  res.json({ data: formatConfigResource(config) });
});

app.put('/api/admin/configs/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const existing = Number.isInteger(id) ? findConfigById(id) : undefined;
  if (!existing) {
    res.status(404).json({ message: 'No query results for model [Config].' });
    return;
  }

  const body = req.body ?? {};
  if (body.consent_type !== undefined && body.consent_type !== null && !['opt-in', 'opt-out'].includes(body.consent_type)) {
    validationError(res, { consent_type: ['The selected consent type is invalid.'] });
    return;
  }

  const updated = updateConfigById(id, {
    version: body.version,
    consent_type: body.consent_type,
    consent_lifetime: body.consent_lifetime !== undefined ? Number(body.consent_lifetime) : undefined,
    is_granular_policy: body.is_granular_policy !== undefined ? Boolean(body.is_granular_policy) : undefined,
    google_consent_mode_enabled: body.google_consent_mode_enabled !== undefined ? Boolean(body.google_consent_mode_enabled) : undefined,
    microsoft_consent_mode_enabled: body.microsoft_consent_mode_enabled !== undefined ? Boolean(body.microsoft_consent_mode_enabled) : undefined,
    bulk_consent: body.bulk_consent,
    categories: body.categories,
    scripts: body.scripts,
    translations: body.translations,
  });

  res.json({ data: formatConfigResource(updated!) });
});

app.delete('/api/admin/configs/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || !deleteConfigById(id)) {
    res.status(404).json({ message: 'No query results for model [Config].' });
    return;
  }
  res.json({ message: 'Configuration deleted successfully' });
});

app.get('/api/admin/consents', (req: Request, res: Response) => {
  const page = Number(req.query.page) || 1;
  res.json(paginateConsents(page));
});

app.get('/api/admin/consents/api-key/:apiKey', (req: Request, res: Response) => {
  const page = Number(req.query.page) || 1;
  res.json(paginateConsents(page, String(req.params.apiKey)));
});

app.get('/api/admin/consents/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  const consent = Number.isInteger(id) ? findConsentById(id) : undefined;
  if (!consent) {
    res.status(404).json({ message: 'No query results for model [Consent].' });
    return;
  }
  res.json(consent);
});

// --- Auth & Cookie Settings ---
function handleLogin(req: Request, res: Response) {
  const { email, password } = req.body ?? {};
  const errors: Record<string, string[]> = {};
  if (typeof email !== 'string' || !email.includes('@')) {
    errors.email = ['The email field must be a valid email address.'];
  }
  if (typeof password !== 'string' || !password) {
    errors.password = ['The password field is required.'];
  }
  if (Object.keys(errors).length > 0) {
    validationError(res, errors);
    return;
  }

  const result = verifyUserCredentials(email, password);
  if (!result) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  res.json({ token: result.token, user: sanitizeUser(result.user) });
}

function handleRegister(req: Request, res: Response) {
  const { name, email, password, password_confirmation } = req.body ?? {};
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
    validationError(res, errors);
    return;
  }

  const { user, token } = createUser(name.trim(), email.trim(), password);
  res.status(201).json({
    message: 'User registered successfully',
    user: sanitizeUser(user),
    token,
  });
}

function handleGetCookieSettings(_req: Request, res: Response) {
  res.json(getCookieSetting());
}

const allowedCategories = new Set(['necessary', 'performance', 'functional', 'advertising']);
const allowedAnimations = new Set(['none', 'fade', 'slide', 'bounce']);

function handleUpdateCookieSettings(req: Request, res: Response) {
  const body = req.body ?? {};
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
    if (typeof body[field] !== 'string' || !body[field].trim()) {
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
  if (!['top', 'bottom'].includes(body.bannerPosition)) {
    errors.bannerPosition = ['The bannerPosition field must be top or bottom.'];
  }
  if (body.bannerAnimation !== undefined && body.bannerAnimation !== null && !allowedAnimations.has(body.bannerAnimation)) {
    errors.bannerAnimation = ['The bannerAnimation field is invalid.'];
  }

  if (Object.keys(errors).length > 0) {
    validationError(res, errors);
    return;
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

  res.json({ message: 'Settings saved', settings: saved });
}

app.post('/api/login', handleLogin);
app.post('/api/register', handleRegister);

app.get('/api/cookie-settings', requireAuth, handleGetCookieSettings);
app.post('/api/cookie-settings', requireAuth, handleUpdateCookieSettings);

// Proxy routes ported from routes/api.php
app.all('/api/proxy/api/{*rest}', (req: Request, res: Response) => {
  const subPath = req.path.replace(/^\/api\/proxy\/api\/?/i, '').toLowerCase();
  if (subPath === 'register' && req.method === 'POST') return handleRegister(req, res);
  if (subPath === 'login' && req.method === 'POST') return handleLogin(req, res);
  if (subPath === 'cookie-settings') {
    if (req.method === 'GET') return handleGetCookieSettings(req, res);
    if (req.method === 'POST') return handleUpdateCookieSettings(req, res);
  }
  res.status(404).json({ error: `Route not found: ${subPath}` });
});

app.all('/api/proxy/{*rest}', (req: Request, res: Response) => {
  const rawPath = req.path.replace(/^\/api\/proxy\/?/i, '');
  if (rawPath.startsWith('api/')) {
    const actualPath = rawPath.slice(4).toLowerCase();
    if (actualPath === 'register' && req.method === 'POST') return handleRegister(req, res);
    if (actualPath === 'login' && req.method === 'POST') return handleLogin(req, res);
    if (actualPath === 'cookie-settings') {
      if (req.method === 'GET') return handleGetCookieSettings(req, res);
      if (req.method === 'POST') return handleUpdateCookieSettings(req, res);
    }
  }
  res.status(404).json({ error: `Route not found: ${rawPath}` });
});

app.use(express.static(publicDir));

if (!process.env.VERCEL) {
  app.listen(PORT, HOST, () => {
    console.log(`CookieShield Backend listening on http://${HOST}:${PORT}`);
  });
}

export default app;

require('dotenv').config();

const express = require('express');
const path = require('path');
const cors = require('cors');
const morgan = require('morgan');
const fs = require('fs');
const { body, validationResult } = require('express-validator');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { adminAuthLimiter, reservationLimiter, passwordResetLimiter, passwordChangeLimiter, inviteLimiter, ssoStartLimiter } = require('./server/middleware/rateLimiter');
const { requireAdmin, requireAiAccess } = require('./server/middleware/access');
const {
  validateGiftCreate,
  validateGiftUpdate,
  validateGiftId,
  validateReserve,
  validateUnreserve,
  validateClaim,
  validateHoliday,
  validateJoint,
  validatePurchased,
  validateReferenceCreate,
  validateReferenceUpdate,
  validateProfile
} = require('./server/middleware/validation');
const { generateToken, extractAuth, loadCurrentUser, requireAuth, requireOwner } = require('./server/middleware/auth');
const GiftModel = require('./server/models/Gift');
const GiftImageModel = require('./server/models/GiftImage');
const HolidayModel = require('./server/models/Holiday');
const UserModel = require('./server/models/User');
const InviteModel = require('./server/models/Invite');
const CategoryModel = require('./server/models/Category');
const PriorityModel = require('./server/models/Priority');
const MigrationManager = require('./server/migrations/migrationManager');
const { initDatabase } = require('./server/db');
const { config, validateConfig } = require('./server/config/env');
const { keepPageFacts } = require('./server/utils/product');
const { createMetadataService, requireMetadataUser, metadataErrorHandler } = require('./server/routes/metadata');
const { jsonBody, jsonBodyErrorHandler } = require('./server/middleware/jsonBody');
const { translateText, languageNames } = require('./server/utils/translate');
const { createOidcAuth } = require('./server/auth/oidc');
const { safeRequestUrl } = require('./server/utils/request-logging');
const { createImageCopies } = require('./server/utils/imageCopies');
const { renderPage } = require('./server/utils/page');
const { withAsyncErrors, databaseClientError } = require('./server/utils/errors');
const { isValidNewPassword, PASSWORD_LENGTH_ERROR } = require('./server/utils/password');

validateConfig();

const app = withAsyncErrors(express());
app.disable('x-powered-by');

// Docker copies the built frontend to public/; `npm run build` leaves it in frontend/dist/.
const staticDir = ['public', 'frontend/dist']
  .map(dir => path.join(__dirname, dir))
  .find(dir => fs.existsSync(path.join(dir, 'index.html'))) || path.join(__dirname, 'public');

let page;
function sendPage(req, res, next) {
  if (page === undefined) {
    const file = path.join(staticDir, 'index.html');
    page = fs.existsSync(file)
      ? renderPage(fs.readFileSync(file, 'utf8'), config.appUrl)
      : null;
  }
  if (page === null) return next();
  res.set('Cache-Control', 'public, max-age=0').type('html').send(page);
}

let db;
let Gift, GiftImage, Holiday, User, Invite, Category, Priority;
let imageCopies;
let oidcAuth = null;
const startTime = Date.now();

// Initialize database
async function initDB() {
  const result = await initDatabase({ dbPath: config.dbPath });
  db = result.db;

  // Run migrations
  const migrationManager = new MigrationManager(db, path.join(__dirname, 'server/migrations'));
  await migrationManager.migrate();

  // Initialize models
  Gift = new GiftModel(db);
  GiftImage = new GiftImageModel(db);
  Holiday = new HolidayModel(db);
  imageCopies = createImageCopies(GiftImage);
  User = new UserModel(db);
  Invite = new InviteModel(db);
  Category = new CategoryModel(db);
  Priority = new PriorityModel(db);

  // Seed users from USERS env var: "slug:Name:password:emoji:email,..."
  await seedUsers();

  // Assign orphan gifts
  await assignOrphanGifts();
}

async function seedUsers() {
  const usersEnv = process.env.USERS || config.defaultUsers;
  if (!usersEnv) return;

  const userEntries = usersEnv.split(',').map(entry => entry.trim()).filter(Boolean);
  for (const [index, entry] of userEntries.entries()) {
    const parts = entry.split(':');
    if (parts.length < 3) {
      console.warn(`⚠️ Invalid USERS entry #${index + 1} (expected slug:name:password[:emoji[:email]])`);
      continue;
    }
    const [slug, name, password, emoji, email] = parts;
    const trimmedSlug = slug.trim();
    await User.seed({
      slug: trimmedSlug,
      name: name.trim(),
      admin_password: password.trim(),
      avatar_emoji: emoji ? emoji.trim() : '🎁',
      email: email ? email.trim() : null,
      is_admin: index === 0 || trimmedSlug === 'alexey',
      can_use_ai: true
    });
    console.log(`👤 User "${name.trim()}" (/${trimmedSlug}) ready`);
  }
}

async function assignOrphanGifts() {
  const users = await User.findAll();
  if (users.length === 0) return;

  const orphanCount = await Gift.assignOrphans(users[0].id);
  if (orphanCount > 0) {
    console.log(`📦 Assigned ${orphanCount} existing gift(s) to "${users[0].name}"`);
  }
}

// CORS. Browsers also send Origin for same-origin requests, so the app's own host always passes.
// APP_URL covers proxies that do not forward the original Host header.
function isSameOrigin(origin, req) {
  try {
    return new URL(origin).host === req.get('Host') || origin === new URL(config.appUrl).origin;
  } catch { return false; }
}

app.use(cors((req, callback) => {
  const origin = req.get('Origin');
  if (origin && !config.allowedOrigins.includes('*') &&
      !config.allowedOrigins.includes(origin) && !isSameOrigin(origin, req)) {
    return callback(new Error('CORS policy: This origin is not allowed'));
  }
  callback(null, { origin: true, credentials: true });
}));

if (!config.skipMorganInTest) {
  morgan.token('safe-url', req => safeRequestUrl(req, config.oidcEnabled));
  app.use(morgan(':method :safe-url :status :response-time ms - :res[content-length]'));
}

app.use(jsonBody());
app.get(['/', '/index.html'], sendPage);
app.use(express.static(staticDir));

// Auth middleware on all routes
app.use(extractAuth);
app.use(loadCurrentUser(() => User));

// ==================== HELPER MIDDLEWARE ====================

function resolveUser(req, res, next) {
  (async () => {
    const user = await User.findBySlug(req.params.slug);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    req.wishlistUser = user;
    next();
  })().catch(next);
}

function normalizeOptionalString(value) {
  if (value === undefined || value === null) return null;
  const trimmed = String(value).trim();
  return trimmed || null;
}

function isValidSlug(slug) {
  return /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug);
}

function getCredentialUserId(value) {
  if (!/^\d+$/.test(value)) return null;
  const id = Number(value);
  return id > 0 && id <= 2147483647 ? id : null;
}

function getInviteUrl(token) {
  return `${config.appUrl.replace(/\/$/, '')}/#/invite/${encodeURIComponent(token)}`;
}

// ==================== AUTH ROUTES ====================

// Get auth config (SSO availability)
app.get('/api/auth/config', (req, res) => {
  const ssoEnabled = config.oidcEnabled || config.authentikEnabled;
  res.json({
    sso: ssoEnabled,
    ssoUrl: config.authentikEnabled ? config.authentikUrl : null,
    ssoProvider: config.oidcEnabled ? 'oidc' : config.authentikEnabled ? 'authentik' : null
  });
});

// Login with password → JWT
app.post('/api/auth/login', adminAuthLimiter, async (req, res) => {
  try {
    const { slug, password } = req.body;
    if (!slug || !password || typeof slug !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'slug and password required', code: 'VALIDATION_FAILED' });
    }

    const user = await User.findBySlug(slug);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }

    const valid = await User.verifyPassword(user, password);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }

    const token = generateToken(user);
    res.json({ token, user: User.sanitizeUser(user) });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// SSO: redirect to Authentik authorization page
app.get('/api/auth/sso/redirect', ssoStartLimiter, (req, res) => {
  if (config.oidcEnabled) {
    if (!oidcAuth) return res.status(404).json({ error: 'SSO not enabled' });
    return oidcAuth.redirect(req, res);
  }
  if (!config.authentikEnabled) {
    return res.status(404).json({ error: 'SSO not enabled' });
  }
  const params = new URLSearchParams({
    client_id: config.authentikClientId,
    response_type: 'code',
    redirect_uri: `${config.appUrl}/api/auth/sso/callback`,
    scope: 'openid email profile',
  });
  // Support silent auth check (prompt=none)
  if (req.query.prompt === 'none') {
    params.set('prompt', 'none');
  }
  res.redirect(`${config.authentikUrl}/application/o/authorize/?${params}`);
});

// SSO: callback from Authentik with authorization code
app.get('/api/auth/sso/callback', async (req, res) => {
  if (config.oidcEnabled) {
    if (!oidcAuth) return res.status(404).json({ error: 'SSO not enabled' });
    return oidcAuth.callback(req, res);
  }
  try {
    const { code, error: authError } = req.query;
    // Silent auth failed (prompt=none, user not logged in) — just go home quietly
    if (authError || !code) {
      return res.redirect('/');
    }

    // Exchange code for tokens
    const tokenUrl = `${config.authentikUrl}/application/o/token/`;
    const fetch = (await import('node-fetch')).default;
    const tokenRes = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: `${config.appUrl}/api/auth/sso/callback`,
        client_id: config.authentikClientId,
        client_secret: config.authentikClientSecret,
      }),
    });

    if (!tokenRes.ok) {
      console.error('SSO token exchange failed:', await tokenRes.text());
      return res.redirect('/#/login-error?error=token_exchange');
    }

    const tokens = await tokenRes.json();

    // Get user info from Authentik
    const userInfoRes = await fetch(`${config.authentikUrl}/application/o/userinfo/`, {
      headers: { 'Authorization': `Bearer ${tokens.access_token}` },
    });

    if (!userInfoRes.ok) {
      return res.redirect('/#/login-error?error=userinfo');
    }

    const userInfo = await userInfoRes.json();
    const email = userInfo.email;

    if (!email) {
      return res.redirect('/#/login-error?error=no_email');
    }

    // Find wishlist user by email
    const user = await User.findByEmail(email);
    if (!user) {
      return res.redirect(`/#/login-error?error=no_account&email=${encodeURIComponent(email)}`);
    }

    // Generate our JWT and redirect to frontend with token + slug
    const jwt = generateToken(user);
    res.redirect(`/#/sso-complete?token=${jwt}&slug=${user.slug}`);
  } catch (error) {
    console.error('SSO callback error:', error);
    res.redirect('/#/login-error?error=server');
  }
});

// Get current auth state
app.get('/api/auth/me', async (req, res) => {
  if (!req.currentUser) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  res.json(req.currentUser);
});

// ==================== INVITES ====================

app.get('/api/admin/invites', requireAdmin, async (req, res) => {
  const invites = await Invite.findAll();
  res.json(invites);
});

app.post('/api/admin/invites', requireAdmin, async (req, res) => {
  try {
    const email = normalizeOptionalString(req.body.email);
    const nameHint = normalizeOptionalString(req.body.name_hint);

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Invalid email' });
    }
    if (nameHint && nameHint.length > 100) {
      return res.status(400).json({ error: 'Name hint is too long' });
    }

    const { token, invite } = await Invite.create({
      created_by_user_id: req.currentUser.id,
      email,
      name_hint: nameHint,
      can_use_ai: Boolean(req.body.can_use_ai)
    });

    res.status(201).json({
      ...invite,
      invite_url: getInviteUrl(token)
    });
  } catch (error) {
    console.error('Create invite error:', error);
    res.status(500).json({ error: 'Failed to create invite' });
  }
});

app.post('/api/admin/invites/:id/revoke', requireAdmin, async (req, res) => {
  const id = getCredentialUserId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: 'Invalid invite id' });
  }

  const invite = await Invite.findById(id);
  if (!invite) return res.status(404).json({ error: 'Invite not found' });
  if (Invite.getStatus(invite) !== 'active') {
    return res.status(400).json({ error: 'Invite is not active' });
  }

  const updated = await Invite.revoke(id);
  res.json(Invite.sanitizeInvite(updated));
});

// Every member may invite friends; access flags are only for admins to give.
app.get('/api/my/invites', requireAuth, async (req, res) => {
  res.json({ invites: await Invite.findByCreator(req.currentUser.id), max_active: InviteModel.MAX_ACTIVE_PER_MEMBER });
});

app.post('/api/my/invites', requireAuth, inviteLimiter, async (req, res) => {
  const nameHint = normalizeOptionalString(req.body.name_hint);
  if (nameHint && nameHint.length > 100) {
    return res.status(400).json({ error: 'Name hint is too long', code: 'VALIDATION_FAILED' });
  }
  const created = await Invite.createByMember(req.currentUser.id, nameHint);
  if (!created) return res.status(409).json({ error: 'Too many active invites', code: 'TOO_MANY_INVITES' });
  res.status(201).json({ ...Invite.presentToCreator(created.invite), invite_url: getInviteUrl(created.token) });
});

app.post('/api/my/invites/:id/revoke', requireAuth, async (req, res) => {
  const id = getCredentialUserId(req.params.id);
  if (id === null) return res.status(400).json({ error: 'Invalid invite id' });
  const invite = await Invite.findById(id);
  // The same answer for someone else's invite: do not tell that it exists
  if (!invite || invite.created_by_user_id !== req.currentUser.id) {
    return res.status(404).json({ error: 'Invite not found' });
  }
  if (Invite.getStatus(invite) !== 'active') return res.status(400).json({ error: 'Invite is not active' });
  res.json(Invite.presentToCreator(await Invite.revoke(id)));
});

app.get('/api/admin/users', requireAdmin, async (req, res) => {
  const users = (await User.findAll()).map(u => User.sanitizeUser(u));
  res.json(users);
});

app.patch('/api/admin/users/:id/email', requireAdmin,
  body('email').isString().bail().trim().isEmail(),
  async (req, res, next) => {
    const id = getCredentialUserId(req.params.id);
    if (id === null) {
      return res.status(400).json({ error: 'Invalid user id' });
    }
    if (!validationResult(req).isEmpty()) {
      return res.status(400).json({ error: 'Invalid email', code: 'INVALID_EMAIL' });
    }
    try {
      const updated = await User.updateAdminEmail(id, req.body.email);
      if (!updated) return res.status(404).json({ error: 'User not found' });
      res.json(User.sanitizeUser(updated));
    } catch (error) {
      if ((error.code === '23505' && error.constraint === 'idx_users_email') ||
          error.message === 'UNIQUE constraint failed: users.email') {
        return res.status(409).json({ error: 'Email is already in use', code: 'EMAIL_IN_USE' });
      }
      next(error);
    }
  }
);

app.post('/api/admin/users/:id/password-reset-link', requireAdmin, async (req, res, next) => {
  const id = getCredentialUserId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: 'Invalid user id' });
  }
  try {
    const reset = await User.createPasswordReset(id);
    if (!reset) return res.status(404).json({ error: 'User not found' });
    res.set('Cache-Control', 'no-store').status(201).json({
      reset_url: `${config.appUrl.replace(/\/$/, '')}/#/reset-password/${reset.token}`,
      expires_at: reset.expiresAt
    });
  } catch (error) {
    next(error);
  }
});

app.patch('/api/admin/users/:id/access', requireAdmin, async (req, res) => {
  const id = getCredentialUserId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: 'Invalid user id' });
  }

  const user = await User.findById(id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const updates = {};
  if (req.body.is_admin !== undefined) updates.is_admin = Boolean(req.body.is_admin);
  if (req.body.can_use_ai !== undefined) updates.can_use_ai = Boolean(req.body.can_use_ai);

  if (Object.keys(updates).length === 0) {
    return res.status(400).json({ error: 'No access changes provided' });
  }

  if (updates.is_admin === false && Boolean(user.is_admin)) {
    const otherAdmins = await User.countAdmins(id);
    if (otherAdmins === 0) {
      return res.status(400).json({ error: 'Cannot remove the last admin', code: 'LAST_ADMIN' });
    }
  }

  const updated = await User.updateAccess(id, updates);
  res.json(User.sanitizeUser(updated));
});

app.get('/api/invites/:token', async (req, res) => {
  const invite = await Invite.findByToken(req.params.token);
  if (!invite) return res.status(404).json({ error: 'Invite not found' });

  const status = Invite.getStatus(invite);
  if (status !== 'active') {
    return res.status(410).json({ error: `Invite is ${status}` });
  }

  res.json(Invite.sanitizePublicInvite(invite));
});

app.post('/api/invites/:token/accept', async (req, res) => {
  try {
    let invite = await Invite.findByToken(req.params.token);
    if (!invite) return res.status(404).json({ error: 'Invite not found' });

    let status = Invite.getStatus(invite);
    if (status !== 'active') {
      return res.status(410).json({ error: `Invite is ${status}` });
    }

    const slug = normalizeOptionalString(req.body.slug)?.toLowerCase();
    const name = normalizeOptionalString(req.body.name || invite.name_hint);
    const { password } = req.body;

    if (!slug || !name || !password) {
      return res.status(400).json({ error: 'slug, name, and password are required' });
    }
    if (!isValidSlug(slug)) {
      return res.status(400).json({ error: 'Slug must be 3-40 lowercase letters, numbers, or hyphens' });
    }
    if (name.length > 100) {
      return res.status(400).json({ error: 'Name is too long' });
    }
    if (!isValidNewPassword(password)) {
      return res.status(400).json(PASSWORD_LENGTH_ERROR);
    }

    const user = await db.transaction(async (txDb) => {
      const txUser = new UserModel(txDb);
      const txInvite = new InviteModel(txDb);

      invite = await txInvite.findByToken(req.params.token);
      if (!invite) {
        const error = new Error('Invite not found');
        error.statusCode = 404;
        throw error;
      }

      status = txInvite.getStatus(invite);
      if (status !== 'active') {
        const error = new Error(`Invite is ${status}`);
        error.statusCode = 410;
        throw error;
      }

      const existingSlug = await txUser.findBySlug(slug);
      if (existingSlug) {
        const error = new Error('Slug is already taken');
        error.statusCode = 409;
        error.publicCode = 'SLUG_TAKEN';
        throw error;
      }

      const createdUser = await txUser.create({
        slug,
        name,
        admin_password: password,
        avatar_emoji: '🎁',
        email: invite.email || null,
        is_admin: false,
        can_use_ai: Boolean(invite.can_use_ai)
      });

      const used = await txInvite.markUsed(invite.id, createdUser.id);
      if (used.changes !== 1) {
        const usedStatus = txInvite.getStatus(used.invite || invite);
        const error = new Error(`Invite is ${usedStatus}`);
        error.statusCode = 410;
        throw error;
      }

      return createdUser;
    });

    const token = generateToken(user);
    res.status(201).json({ token, user: User.sanitizeUser(user) });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ error: error.message, code: error.publicCode });
    }
    if (error.message && /unique|duplicate/i.test(error.message)) {
      return res.status(409).json({ error: 'User already exists' });
    }
    console.error('Accept invite error:', error);
    res.status(500).json({ error: 'Failed to accept invite' });
  }
});

// ==================== HEALTH ====================

app.get('/health', async (req, res) => {
  const uptime = Math.floor((Date.now() - startTime) / 1000);
  try {
    const giftCount = await Gift.countAll();
    res.json({
      status: 'ok',
      uptime: `${uptime}s`,
      database: { connected: true, type: db.dialect, gifts: giftCount },
      timestamp: new Date().toISOString()
    });
  } catch {
    res.status(500).json({ status: 'error', error: 'Database connection failed' });
  }
});

// ==================== USER ROUTES ====================

app.post('/api/auth/reset-password', passwordResetLimiter, async (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const { token, new_password: password } = req.body ?? {};
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return res.status(400).json({ error: 'Invalid reset link', code: 'RESET_LINK_INVALID' });
  }
  if (!isValidNewPassword(password)) {
    return res.status(400).json(PASSWORD_LENGTH_ERROR);
  }
  try {
    if (!(await User.resetPassword(token, password))) {
      return res.status(400).json({ error: 'Invalid reset link', code: 'RESET_LINK_INVALID' });
    }
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// Update own profile (email, name, emoji)
app.put('/api/auth/profile', requireAuth, validateProfile, async (req, res) => {
  const user = await User.findById(req.authUser.id);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const { email, name, avatar_emoji, ai_language } = req.body;
  try {
    await User.updateProfile(user.id, {
      email: email !== undefined ? email : user.email,
      name: name !== undefined ? name : user.name,
      avatar_emoji: avatar_emoji || user.avatar_emoji,
      ai_language: ai_language !== undefined ? ai_language : user.ai_language
    });
  } catch (error) {
    if (databaseClientError(error)?.status === 409) {
      return res.status(409).json({ error: 'Email is already in use', code: 'EMAIL_IN_USE' });
    }
    throw error;
  }

  res.json(User.sanitizeUser(await User.findById(user.id)));
});

// Change own password. Revokes every issued session and returns a token for this one.
app.post('/api/auth/change-password', requireAuth, passwordChangeLimiter, async (req, res) => {
  const { current_password, new_password } = req.body;
  if (typeof current_password !== 'string' || !current_password) {
    return res.status(400).json({ error: 'current_password is required', code: 'VALIDATION_FAILED' });
  }
  if (!isValidNewPassword(new_password)) {
    return res.status(400).json(PASSWORD_LENGTH_ERROR);
  }

  const user = await User.findById(req.authUser.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (!(await User.verifyPassword(user, current_password))) {
    return res.status(403).json({ error: 'Current password is incorrect', code: 'WRONG_PASSWORD' });
  }

  await User.changePassword(user.id, new_password);
  res.json({ success: true, token: generateToken(await User.findById(user.id)) });
});

// Members only: guests open a single wishlist by its link and must not see the others.
app.get('/api/users', requireAuth, async (req, res) => {
  const [users, summaries, holidays] = await Promise.all([User.findAll(), Gift.summarizeByUser(), Holiday.findAllByUser()]);
  const empty = { available_count: 0, preview_images: [] };
  res.json(users.map(u => ({ ...User.publicUser(u), ...(summaries.get(u.id) || empty), holidays: holidays.get(u.id) || [] })));
});

app.get('/api/users/:slug', resolveUser, (req, res) => {
  res.json(User.publicUser(req.wishlistUser));
});

// ==================== CATEGORY & PRIORITY ROUTES ====================

app.get('/api/categories', async (req, res) => {
  const locale = req.query.locale || 'ru';
  const categories = await Category.findAll(locale);
  res.json(categories);
});

app.post('/api/categories', requireAdmin, validateReferenceCreate, async (req, res) => {
  res.json(await Category.create(req.body));
});

app.put('/api/categories/:code', requireAdmin, validateReferenceUpdate, async (req, res) => {
  const existing = await Category.findByCode(req.params.code);
  if (!existing) return res.status(404).json({ error: 'Category not found' });
  const updated = await Category.update(req.params.code, req.body);
  res.json(updated);
});

app.delete('/api/categories/:code', requireAdmin, async (req, res) => {
  await Category.delete(req.params.code);
  res.status(204).send();
});

app.get('/api/priorities', async (req, res) => {
  const locale = req.query.locale || 'ru';
  const priorities = await Priority.findAll(locale);
  res.json(priorities);
});

app.post('/api/priorities', requireAdmin, validateReferenceCreate, async (req, res) => {
  res.json(await Priority.create(req.body));
});

app.put('/api/priorities/:code', requireAdmin, validateReferenceUpdate, async (req, res) => {
  const existing = await Priority.findByCode(req.params.code);
  if (!existing) return res.status(404).json({ error: 'Priority not found' });
  const updated = await Priority.update(req.params.code, req.body);
  res.json(updated);
});

app.delete('/api/priorities/:code', requireAdmin, async (req, res) => {
  await Priority.delete(req.params.code);
  res.status(204).send();
});

// ==================== TRANSLATE ====================

app.post('/api/translate', requireAuth, requireAiAccess, async (req, res) => {
  try {
    const { text, from, to } = req.body;
    if (!text || !from || !to || !Array.isArray(to)) {
      return res.status(400).json({ error: 'text, from, and to[] are required' });
    }
    const result = await translateText(text, from, to);
    res.json(result);
  } catch (error) {
    console.error('Translation error:', error);
    res.status(500).json({ error: 'Translation failed' });
  }
});

// ==================== USER-SCOPED GIFT ROUTES ====================

const viewerId = req => req.authUser?.id ?? null;
/** The member who may hold a reservation here: owners do not reserve their own gifts. */
const memberId = req => (viewerId(req) === req.wishlistUser.id ? null : viewerId(req));

async function sendGift(req, res, gift) {
  const [presented] = await Gift.present([gift], viewerId(req));
  res.json(presented);
}

app.get('/api/my/reservations', requireAuth, async (req, res) => {
  res.json(await Gift.findReservedBy(req.authUser.id));
});

app.get('/api/my/holidays', requireAuth, async (req, res) => {
  res.json(await Holiday.findByUser(req.authUser.id));
});

app.post('/api/my/holidays', requireAuth, validateHoliday, async (req, res) => {
  const { title, month, day } = req.body;
  const holiday = await Holiday.create(req.authUser.id, { title, month, day });
  if (!holiday) return res.status(400).json({ error: 'Too many dates', code: 'TOO_MANY_HOLIDAYS' });
  res.status(201).json(holiday);
});

app.delete('/api/my/holidays/:id', requireAuth, validateGiftId, async (req, res) => {
  const deleted = await Holiday.delete(parseInt(req.params.id), req.authUser.id);
  if (!deleted) return res.status(404).json({ error: 'Not found' });
  res.status(204).send();
});

// Only for gifts that the owner has deleted; other reservations are cancelled.
app.delete('/api/my/reservations/:id', requireAuth, validateGiftId, async (req, res) => {
  const dismissed = await Gift.dismissDeleted(parseInt(req.params.id), req.authUser.id);
  if (!dismissed) return res.status(404).json({ error: 'Not found' });
  res.status(204).send();
});

app.get('/api/users/:slug/gifts', resolveUser, async (req, res) => {
  res.json(await Gift.present(await Gift.findAll(req.wishlistUser.id), viewerId(req)));
});

app.get('/api/users/:slug/gifts/:id', resolveUser, validateGiftId, async (req, res) => {
  const gift = await Gift.findById(parseInt(req.params.id));
  if (!gift || gift.user_id !== req.wishlistUser.id) {
    return res.status(404).json({ error: 'Not found' });
  }
  await sendGift(req, res, gift);
});

app.post('/api/users/:slug/gifts', resolveUser, requireOwner, validateGiftCreate, async (req, res) => {
  const gift = await Gift.create({ ...req.body, user_id: req.wishlistUser.id });
  if (config.imageCopies) imageCopies.add(gift.image_url);
  res.json(Gift.sanitizeGift(gift));
});

app.put('/api/users/:slug/gifts/:id', resolveUser, requireOwner, validateGiftUpdate, async (req, res) => {
  const id = parseInt(req.params.id);
  const gift = await Gift.findById(id);
  if (!gift || gift.user_id !== req.wishlistUser.id) {
    return res.status(404).json({ error: 'Not found' });
  }
  const updated = await Gift.update(id, req.body);
  if (config.imageCopies && req.body.image_url) imageCopies.add(updated?.image_url);
  res.json(Gift.sanitizeGift(updated));
});

app.delete('/api/users/:slug/gifts/:id', resolveUser, requireOwner, validateGiftId, async (req, res) => {
  const id = parseInt(req.params.id);
  const gift = await Gift.findById(id);
  if (!gift || gift.user_id !== req.wishlistUser.id) {
    return res.status(404).json({ error: 'Not found' });
  }
  await Gift.delete(id);
  res.status(204).send();
});

// Explain why a conditional state change did not apply (the gift may have changed meanwhile).
function sendReservationConflict(res, gift, secretCode) {
  if (!gift) return res.status(404).json({ error: 'Not found' });
  if (gift.status === 'gifted') return res.status(400).json({ error: 'Gift is archived', code: 'GIFT_ARCHIVED' });
  if (secretCode === undefined) return res.status(400).json({ error: 'Already reserved', code: 'ALREADY_RESERVED' });
  if (!gift.reserved) return res.status(400).json({ error: 'Not reserved', code: 'NOT_RESERVED' });
  return res.status(403).json({ error: 'Wrong secret code', code: 'WRONG_SECRET_CODE' });
}

app.post('/api/users/:slug/gifts/:id/reserve', reservationLimiter, resolveUser, validateReserve, async (req, res) => {
  const { secret_code, reserved_by, joint } = req.body;
  const id = parseInt(req.params.id);

  const gift = await Gift.findById(id);
  if (!gift || gift.user_id !== req.wishlistUser.id) {
    return res.status(404).json({ error: 'Not found' });
  }

  const updated = await Gift.reserve(id, { secretCode: secret_code, reservedBy: reserved_by, memberId: memberId(req), joint: joint === true });
  if (!updated) return sendReservationConflict(res, await Gift.findById(id));
  await sendGift(req, res, updated);
});

app.post('/api/users/:slug/gifts/:id/unreserve', reservationLimiter, resolveUser, validateUnreserve, async (req, res) => {
  const { secret_code } = req.body;
  const id = parseInt(req.params.id);

  const gift = await Gift.findById(id);
  if (!gift || gift.user_id !== req.wishlistUser.id) {
    return res.status(404).json({ error: 'Not found' });
  }

  const updated = await Gift.unreserve(id, { secretCode: secret_code, memberId: memberId(req) });
  if (!updated) return sendReservationConflict(res, await Gift.findById(id), secret_code || '');
  await sendGift(req, res, updated);
});

app.post('/api/users/:slug/gifts/:id/purchased', reservationLimiter, resolveUser, validatePurchased, async (req, res) => {
  const { secret_code } = req.body;
  const id = parseInt(req.params.id);

  const gift = await Gift.findById(id);
  if (!gift || gift.user_id !== req.wishlistUser.id) {
    return res.status(404).json({ error: 'Not found' });
  }

  const updated = await Gift.markPurchased(id, { secretCode: secret_code, memberId: memberId(req) });
  if (!updated) return sendReservationConflict(res, await Gift.findById(id), secret_code || '');
  await sendGift(req, res, updated);
});

app.post('/api/users/:slug/gifts/:id/claim', reservationLimiter, resolveUser, requireAuth, validateClaim, async (req, res) => {
  const { secret_code } = req.body;
  const id = parseInt(req.params.id);

  const gift = await Gift.findById(id);
  if (!gift || gift.user_id !== req.wishlistUser.id) {
    return res.status(404).json({ error: 'Not found' });
  }
  if (memberId(req) === null) return res.status(403).json({ error: 'This is your own wishlist' });

  const updated = await Gift.claim(id, secret_code, memberId(req));
  if (!updated) return sendReservationConflict(res, await Gift.findById(id), secret_code);
  await sendGift(req, res, updated);
});

// Joint gifts are for members only, and the owner of the wishlist learns nothing about them.
async function resolveJointGift(req, res, next) {
  if (memberId(req) === null) return res.status(403).json({ error: 'This is your own wishlist' });
  req.gift = await Gift.findById(parseInt(req.params.id));
  if (!req.gift || req.gift.user_id !== req.wishlistUser.id) return res.status(404).json({ error: 'Not found' });
  next();
}
const jointRoute = [reservationLimiter, resolveUser, requireAuth];

app.put('/api/users/:slug/gifts/:id/joint', jointRoute, validateJoint, resolveJointGift, async (req, res) => {
  const updated = await Gift.setJoint(req.gift.id, memberId(req), req.body.open);
  if (!updated) return res.status(409).json({ error: 'Not your reservation', code: 'NOT_RESERVED' });
  await sendGift(req, res, updated);
});

app.post('/api/users/:slug/gifts/:id/join', jointRoute, validateGiftId, resolveJointGift, async (req, res) => {
  const updated = await Gift.join(req.gift.id, memberId(req));
  if (!updated) return res.status(409).json({ error: 'Nobody can join this gift now', code: 'JOINT_CLOSED' });
  await sendGift(req, res, updated);
});

app.post('/api/users/:slug/gifts/:id/leave', jointRoute, validateGiftId, resolveJointGift, async (req, res) => {
  const updated = await Gift.leave(req.gift.id, memberId(req));
  if (!updated) return res.status(409).json({ error: 'You do not take part in this gift', code: 'NOT_RESERVED' });
  await sendGift(req, res, updated);
});

app.post('/api/users/:slug/gifts/:id/gifted', resolveUser, requireOwner, validateGiftId, async (req, res) => {
  const id = parseInt(req.params.id);

  const gift = await Gift.findById(id);
  if (!gift || gift.user_id !== req.wishlistUser.id) {
    return res.status(404).json({ error: 'Not found' });
  }
  if (gift.status === 'gifted') return res.status(400).json({ error: 'Already gifted' });

  const updated = await Gift.markGifted(id);
  res.json(Gift.sanitizeGift(updated));
});

// The address contains the hash of the source URL, so a copy never changes.
app.get('/api/images/:hash', async (req, res) => {
  const data = /^[0-9a-f]{64}$/.test(req.params.hash) && await GiftImage.findData(req.params.hash);
  if (!data) return res.status(404).json({ error: 'Not found' });
  res.set({
    'Cache-Control': 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff'
  }).type('image/webp').send(data);
});

// ==================== METADATA & AI ====================

const metadataService = createMetadataService();
app.post('/api/extract-metadata', requireMetadataUser, metadataService.extractHandler);

app.post('/api/parse-gift', requireAuth, requireAiAccess, async (req, res, next) => {
  const { text, locale = 'ru' } = req.body;

  if (typeof text !== 'string' || text.trim().length === 0) {
    return res.status(400).json({ error: 'Text is required' });
  }
  if (!config.geminiApiKey) {
    return res.status(500).json({ error: 'Gemini API key not configured' });
  }

  try {
    const { metadata, isUrl } = await metadataService.forGift(text, req.currentUser.id, { skipPage: req.body.skip_page === true });

    // Build category list dynamically from DB
    const categories = await Category.findAll(locale);
    const priorities = await Priority.findAll(locale);
    const categoryList = categories.map(c => c.code).join(', ');
    const priorityList = priorities.map(p => `${p.code} (${p.emoji} ${p.name})`).join(', ');

    let inputText = text;
    if (isUrl && metadata.title) {
      inputText = `URL: ${text}\n\nPage Info:\nTitle: ${metadata.title}\nDescription: ${metadata.description || 'N/A'}\nImage: ${metadata.image || 'N/A'}`;
    }

    // The language chosen in the profile wins; until then, follow the interface.
    const profileLanguage = languageNames[req.currentUser.ai_language];
    const descriptionLanguage = profileLanguage || (Object.hasOwn(languageNames, locale) && languageNames[locale]) || languageNames.ru;

    const genAI = new GoogleGenerativeAI(config.geminiApiKey);
    const model = genAI.getGenerativeModel({ model: config.geminiModel });

    const prompt = `Extract gift information from the following text or link and GENERATE a personal, practical description in ${descriptionLanguage}. Return ONLY valid JSON without any additional text or formatting.

Available categories: ${categoryList}
Available priorities: ${priorityList}

Text/Link: ${inputText}

${isUrl && metadata.image ? `IMPORTANT: The image URL "${metadata.image}" was found on the page. Include it in the image_url field.` : ''}

Return JSON in this exact format:
{
  "name": "gift name",
  "description": "personal explanation of why someone would want this",
  "price": "price with currency symbol or null",
  "category": "one of the available categories",
  "priority": "hot, medium, or low",
  "link": "product URL or null",
  "image_url": "product image URL or null"
}

Rules:
- ALWAYS generate a personal description in ${descriptionLanguage}
${profileLanguage ? `- Write the name in ${profileLanguage} too, but keep brand and model names unchanged\n` : ''}- Focus on WHY someone would want this
- Keep descriptions concise (1-2 sentences) but personal
- Default to medium priority if unclear
- Return null for missing optional fields
- Return ONLY JSON, no explanations`;

    const result = await model.generateContent(prompt);
    const response = result.response.text().trim();
    const cleanedResponse = response.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();

    let parsedData;
    try {
      parsedData = JSON.parse(cleanedResponse);
    } catch {
      return res.status(500).json({ error: 'Failed to parse AI response' });
    }

    const validCategories = categories.map(c => c.code);
    const validPriorities = priorities.map(p => p.code);

    if (!parsedData.name) {
      return res.status(500).json({ error: 'AI could not extract gift name' });
    }
    if (!validCategories.includes(parsedData.category)) {
      parsedData.category = validCategories[0] || 'electronics';
    }
    if (!validPriorities.includes(parsedData.priority)) {
      parsedData.priority = 'medium';
    }
    res.json(isUrl ? keepPageFacts(parsedData, metadata, text.trim()) : parsedData);
  } catch (error) {
    if (error.name === 'MetadataError') return next(error);
    console.error('Gemini API processing failed');
    res.status(500).json({ error: 'Failed to process gift with AI' });
  }
});

// ==================== ERROR HANDLING ====================

app.use(jsonBodyErrorHandler);
app.use(metadataErrorHandler);

app.use('/api/*', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const clientError = databaseClientError(err);
  if (clientError) return res.status(clientError.status).json(clientError.body);
  if (Number.isInteger(err.status) && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: 'Bad request' });
  }
  console.error('Error:', err);
  if (err.name === 'ValidationError') {
    return res.status(400).json({ error: err.message });
  }
  if (err.message && err.message.includes('CORS')) {
    return res.status(403).json({ error: 'Origin not allowed' });
  }
  res.status(500).json({ error: 'Internal server error' });
});

// Static files & SPA fallback
if (process.env.NODE_ENV !== 'development') {
  app.get('*', sendPage);
}

// Start
async function startServer() {
  if (config.oidcEnabled) {
    oidcAuth = createOidcAuth({
      settings: config,
      userModel: { findUniqueByEmail: email => User.findUniqueByEmail(email) },
      generateToken
    });
    try {
      await oidcAuth.initialize();
    } catch {
      console.error('OIDC initialization failed');
      process.exitCode = 1;
      return;
    }
  }

  await initDB();
  const PORT = process.env.PORT || 3000;
  const onListening = () => {
    const address = server.address();
    console.log(`🎁 Wishlist app running on http://localhost:${address.port}`);
    if (config.imageCopies) imageCopies.start();
  };
  const testHost = process.env.NODE_ENV === 'test' && process.env.WISHLIST_TEST_HOST;
  const server = testHost ? app.listen(PORT, testHost, onListening) : app.listen(PORT, onListening);
}

startServer().catch(err => {
  console.error('Failed to initialize application:', err);
  process.exitCode = 1;
});

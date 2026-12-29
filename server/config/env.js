const path = require('path');
const { randomBytes } = require('crypto');

// Load environment variables from .env file if dotenv exists
try {
  require('dotenv').config();
} catch {
  // dotenv is optional
}

const DEV_JWT_SECRET = 'wishlist-dev-secret-change-me';
// Published in this repository, so anyone could sign admin tokens with them.
const PUBLIC_JWT_SECRETS = [DEV_JWT_SECRET, 'replace_with_a_long_random_secret'];

/**
 * Outside explicit development/test, never fall back to a publicly known secret:
 * use a random one instead (sessions then end on restart) and warn.
 */
function resolveJwtSecret(value, nodeEnv) {
  const secret = (value || '').trim();
  if (secret && !PUBLIC_JWT_SECRETS.includes(secret)) return { secret, ephemeral: false };
  if (nodeEnv === 'development' || nodeEnv === 'test') {
    return { secret: secret || DEV_JWT_SECRET, ephemeral: false };
  }
  return { secret: randomBytes(48).toString('base64url'), ephemeral: true };
}

const jwtSecret = resolveJwtSecret(process.env.JWT_SECRET, process.env.NODE_ENV);

// Configuration with validation
const config = {
  // Server
  port: parseInt(process.env.PORT) || 3000,
  nodeEnv: process.env.NODE_ENV || 'development',

  // Database
  databaseUrl: process.env.DATABASE_URL || null,
  dbPath: process.env.WISHLIST_DB_PATH || path.join(__dirname, '../../wishlist.db'),

  // Auth
  jwtSecret: jwtSecret.secret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

  // Authentik SSO (legacy OAuth2/OIDC)
  authentikEnabled: process.env.AUTHENTIK_ENABLED === 'true',
  authentikUrl: process.env.AUTHENTIK_URL || null,
  authentikClientId: process.env.AUTHENTIK_CLIENT_ID || null,
  authentikClientSecret: process.env.AUTHENTIK_CLIENT_SECRET || null,
  // Generic OIDC is opt-in; development defaults never point at a personal domain.
  oidcEnabledValue: process.env.OIDC_ENABLED,
  oidcEnabled: process.env.OIDC_ENABLED === 'true',
  oidcIssuer: process.env.OIDC_ISSUER || null,
  oidcClientId: process.env.OIDC_CLIENT_ID || null,
  oidcClientSecret: process.env.OIDC_CLIENT_SECRET || null,
  appUrl: process.env.APP_URL || 'http://localhost:3000',

  // Gemini API
  // Keep own copies of gift pictures. Tests do not use the network unless they ask to.
  imageCopies: process.env.NODE_ENV === 'test' ? process.env.IMAGE_COPIES === 'true' : process.env.IMAGE_COPIES !== 'false',

  geminiApiKey: process.env.GEMINI_API_KEY || null,
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.5-flash',

  // CORS - extra origins; the app's own host and APP_URL are always allowed
  allowedOrigins: process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map(origin => origin.trim()).filter(Boolean)
    : process.env.NODE_ENV === 'production'
    ? []
    : ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175', 'http://localhost:5176', 'http://localhost:3000'],

  // Users - format: "slug:Name:password:emoji:email,slug:Name:password:emoji:email"
  defaultUsers: process.env.USERS || null,

  // Logging
  skipMorganInTest: process.env.NODE_ENV === 'test'
};

// Validate critical configuration
function validateConfig() {
  validateAuthConfig(config);
  const warnings = [];

  if (jwtSecret.ephemeral) {
    warnings.push('JWT_SECRET is missing or publicly known — using a random one, so all sessions end on restart. Set a long random JWT_SECRET.');
  }

  if (warnings.length > 0) {
    console.warn('⚠️  Configuration warnings:');
    warnings.forEach(w => console.warn(`  - ${w}`));
  }

  const dbType = config.databaseUrl ? 'PostgreSQL' : 'SQLite';
  console.log(`🗄️  Database: ${dbType}`);
  console.log(`🌡️  Environment: ${config.nodeEnv}`);
  console.log(`🔗 Allowed origins: ${['same origin', ...config.allowedOrigins].join(', ')}`);
  if (config.authentikEnabled) {
    console.log(`🔐 Authentik SSO: enabled (${config.authentikUrl})`);
  }
  if (config.oidcEnabled) {
    console.log('🔐 OIDC SSO: enabled');
  }
}

function validateAuthConfig(settings) {
  const oidcFields = [settings.oidcIssuer, settings.oidcClientId, settings.oidcClientSecret];
  const legacyFields = [settings.authentikUrl, settings.authentikClientId, settings.authentikClientSecret];
  const oidcConfigured = oidcFields.filter(Boolean).length;
  const legacyConfigured = legacyFields.filter(Boolean).length;

  if (settings.oidcEnabledValue !== undefined && !['true', 'false'].includes(settings.oidcEnabledValue)) {
    throw new Error('OIDC_ENABLED must be true or false');
  }

  if (settings.oidcEnabled && settings.authentikEnabled) {
    throw new Error('OIDC_ENABLED and AUTHENTIK_ENABLED cannot both be true');
  }
  if ((settings.oidcEnabled && oidcConfigured !== oidcFields.length) || (!settings.oidcEnabled && oidcConfigured > 0 && oidcConfigured < oidcFields.length)) {
    throw new Error('OIDC configuration is incomplete');
  }
  if ((settings.authentikEnabled && legacyConfigured !== legacyFields.length) || (!settings.authentikEnabled && legacyConfigured > 0 && legacyConfigured < legacyFields.length)) {
    throw new Error('Authentik configuration is incomplete');
  }

  if (settings.oidcEnabled) {
    let issuer;
    let appUrl;
    try {
      issuer = new URL(settings.oidcIssuer);
      appUrl = new URL(settings.appUrl);
    } catch {
      throw new Error('OIDC issuer and APP_URL must be valid absolute URLs');
    }
    if (issuer.protocol !== 'https:' || issuer.username || issuer.password || issuer.search || issuer.hash) {
      throw new Error('OIDC_ISSUER must be a fixed HTTPS issuer URL');
    }
    if (appUrl.protocol !== 'https:' || appUrl.username || appUrl.password || appUrl.search || appUrl.hash || appUrl.pathname !== '/') {
      throw new Error('APP_URL must be a fixed HTTPS origin when OIDC is enabled');
    }
  }
  return true;
}

module.exports = { config, validateConfig, validateAuthConfig, resolveJwtSecret };

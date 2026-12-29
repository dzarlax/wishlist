const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { clientIp } = require('../utils/client-ip');

// Key by the real client behind Cloudflare/Traefik (see utils/client-ip.js).
// Express trust proxy stays off, so X-Forwarded-For handling is explicit here.
const perClient = {
  keyGenerator: req => ipKeyGenerator(clientIp(req)),
  validate: { xForwardedForHeader: false },
};

const RATE_LIMITED = { error: 'Too many attempts. Please try again later.', code: 'RATE_LIMITED' };

// Rate limiter for admin authentication attempts
// Limits: 10 attempts per 15 minutes per IP
const adminAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: RATE_LIMITED,
  standardHeaders: true,
  legacyHeaders: false,
  ...perClient,
});

// Rate limiter for reservation operations
// Limits: 20 reservations per hour per IP
const reservationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20,
  message: RATE_LIMITED,
  standardHeaders: true,
  legacyHeaders: false,
  ...perClient,
});

const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'Too many password reset attempts', code: 'RESET_RATE_LIMITED' },
  standardHeaders: true,
  legacyHeaders: false,
  ...perClient,
});

// A stolen session must not be able to brute-force the current password.
const passwordChangeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: RATE_LIMITED,
  standardHeaders: true,
  legacyHeaders: false,
  ...perClient,
});

// The limit of active invites does not count revoked ones, so creating them needs its own.
const inviteLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: RATE_LIMITED,
  standardHeaders: true,
  legacyHeaders: false,
  ...perClient,
});

// Every SSO start keeps server-side state, so one client must not fill it.
const ssoStartLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 30,
  handler: (req, res) => res.redirect('/#/login-error?error=rate_limited'),
  standardHeaders: true,
  legacyHeaders: false,
  ...perClient,
});

module.exports = {
  adminAuthLimiter,
  reservationLimiter,
  passwordResetLimiter,
  passwordChangeLimiter,
  inviteLimiter,
  ssoStartLimiter,
};

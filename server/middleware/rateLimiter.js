const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const { clientIp } = require('../utils/client-ip');

// Key by the real client behind Cloudflare/Traefik (see utils/client-ip.js).
// Express trust proxy stays off, so X-Forwarded-For handling is explicit here.
const perClient = {
  keyGenerator: req => ipKeyGenerator(clientIp(req)),
  validate: { xForwardedForHeader: false },
};

// Rate limiter for admin authentication attempts
// Limits: 10 attempts per 15 minutes per IP
const adminAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  message: { error: 'Слишком много попыток авторизации. Попробуйте позже.' },
  standardHeaders: true,
  legacyHeaders: false,
  ...perClient,
});

// Rate limiter for reservation operations
// Limits: 20 reservations per hour per IP
const reservationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20,
  message: { error: 'Слишком много попыток бронирования. Попробуйте позже.' },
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

module.exports = {
  adminAuthLimiter,
  reservationLimiter,
  passwordResetLimiter,
};

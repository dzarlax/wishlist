const { body, param, validationResult } = require('express-validator');
const { languageNames } = require('../utils/translate');

const MAX_ID = 2147483647; // PostgreSQL INTEGER
const CURRENCIES = ['EUR', 'USD', 'RSD'];

const checkValidation = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      code: 'VALIDATION_FAILED',
      details: errors.array().map(err => ({ field: err.path, message: err.msg }))
    });
  }
  next();
};

const giftId = () => param('id').isInt({ min: 1, max: MAX_ID }).withMessage('Invalid gift id');

// isString() comes first: other validators coerce arrays and objects.
const text = (field, max) => body(field)
  .optional({ values: 'null' })
  .isString().withMessage(`${field} must be a string`).bail()
  .trim()
  .isLength({ max }).withMessage(`${field} must be at most ${max} characters`);

const requiredText = (field, max, min = 1) => body(field)
  .isString().withMessage(`${field} is required`).bail()
  .trim()
  .isLength({ min, max }).withMessage(`${field} must be ${min}-${max} characters`);

const url = field => body(field)
  .optional({ values: 'falsy' })
  .isString().withMessage(`${field} must be a string`).bail()
  .trim()
  .isURL({ allow_underscores: true }).withMessage(`${field} must be a valid URL`)
  .isLength({ max: 500 }).withMessage(`${field} must be at most 500 characters`);

const giftFields = () => [
  text('description', 1000),
  text('category_code', 100),
  text('priority_code', 100),
  url('link'),
  url('image_url'),
  text('price', 50),
  body('price_amount')
    .optional({ values: 'null' })
    .custom(value => ['number', 'string'].includes(typeof value)).withMessage('price_amount must be a number').bail()
    .isFloat({ min: 0, max: 1e12 }).withMessage('price_amount must be a non-negative number')
    .toFloat(),
  body('price_currency')
    .optional({ values: 'null' })
    .isIn(CURRENCIES).withMessage(`price_currency must be one of ${CURRENCIES.join(', ')}`)
];

const validateGiftCreate = [requiredText('name', 200), ...giftFields(), checkValidation];

const validateGiftUpdate = [
  giftId(),
  requiredText('name', 200).optional(),
  ...giftFields(),
  checkValidation
];

const validateGiftId = [giftId(), checkValidation];

// Members manage their reservations by session, so only guests must send a code.
// On their own wishlist an owner counts as a guest.
function requireCodeFromGuests(req, res, next) {
  const isMember = req.authUser && req.authUser.id !== req.wishlistUser.id;
  if (!isMember && !req.body.secret_code) return res.status(400).json({ error: 'secret_code is required' });
  next();
}

const validateSecretCode = [giftId(), requiredText('secret_code', 100, 3).optional(), checkValidation, requireCodeFromGuests];

const validateClaim = [giftId(), requiredText('secret_code', 100, 3), checkValidation];

const validateReserve = [
  giftId(),
  requiredText('secret_code', 100, 3).optional(),
  text('reserved_by', 100),
  checkValidation,
  requireCodeFromGuests
];

const validateJoint = [
  giftId(),
  body('open').custom(value => typeof value === 'boolean').withMessage('open must be true or false'),
  checkValidation
];

// 2024 is a leap year: 29 February is a valid date.
const isDate = (month, day) => new Date(Date.UTC(2024, month - 1, day)).getUTCMonth() === month - 1;

const validateHoliday = [
  text('title', 60),
  body('month').custom(value => Number.isInteger(value) && value >= 1 && value <= 12).withMessage('Invalid month'),
  body('day')
    .custom((value, { req }) => Number.isInteger(value) && value >= 1 && value <= 31 && isDate(req.body.month, value))
    .withMessage('Invalid day'),
  checkValidation
];

const referenceFields = [
  text('emoji', 20),
  body('sort_order').optional({ values: 'null' }).isInt({ min: -100000, max: 100000 }).withMessage('Invalid sort_order').toInt(),
  requiredText('name_ru', 100),
  text('name_en', 100),
  text('name_sr', 100)
];

const validateReferenceCreate = [
  body('code')
    .isString().bail()
    .trim()
    .matches(/^[a-z0-9][a-z0-9_-]{0,49}$/i).withMessage('Invalid code'),
  ...referenceFields,
  checkValidation
];

const validateReferenceUpdate = [...referenceFields, checkValidation];

const validateProfile = [
  requiredText('name', 100).optional(),
  text('avatar_emoji', 20),
  body('email')
    .optional({ values: 'falsy' })
    .isString().bail()
    .trim()
    .isEmail().withMessage('Invalid email'),
  body('ai_language')
    .optional({ values: 'null' })
    .custom(value => typeof value === 'string' && Object.hasOwn(languageNames, value))
    .withMessage('Unsupported language'),
  checkValidation
];

module.exports = {
  validateGiftCreate,
  validateGiftUpdate,
  validateGiftId,
  validateReserve,
  validateUnreserve: validateSecretCode,
  validatePurchased: validateSecretCode,
  validateClaim,
  validateHoliday,
  validateJoint,
  validateReferenceCreate,
  validateReferenceUpdate,
  validateProfile,
  checkValidation
};

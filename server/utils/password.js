const MIN_CHARACTERS = 8;
const MAX_BYTES = 72; // bcrypt ignores everything after 72 bytes

function isValidNewPassword(password) {
  return typeof password === 'string' &&
    [...password].length >= MIN_CHARACTERS &&
    Buffer.byteLength(password, 'utf8') <= MAX_BYTES;
}

const PASSWORD_LENGTH_ERROR = {
  error: 'Password must be at least 8 characters and at most 72 bytes',
  code: 'INVALID_PASSWORD_LENGTH'
};

module.exports = { isValidNewPassword, PASSWORD_LENGTH_ERROR };

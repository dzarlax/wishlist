const bcrypt = require('bcryptjs');
const { randomBytes, createHash } = require('node:crypto');

const RESET_TTL_MS = 30 * 60 * 1000;

function hashResetToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

class UserModel {
  constructor(db) {
    this.db = db;
  }

  sanitizeUser(user) {
    if (!user) return null;
    const sanitized = { ...user };
    delete sanitized.admin_password;
    delete sanitized.password_reset_hash;
    delete sanitized.password_reset_expires_at;
    delete sanitized.admin_email_override;
    delete sanitized.token_version;
    sanitized.is_admin = Boolean(sanitized.is_admin);
    sanitized.can_use_ai = Boolean(sanitized.can_use_ai);
    return sanitized;
  }

  /** Fields that anyone may see: the wishlist header and routing need nothing else. */
  publicUser(user) {
    if (!user) return null;
    const { id, slug, name, avatar_emoji } = user;
    return { id, slug, name, avatar_emoji };
  }

  async findAll() {
    return this.db.getAll('SELECT * FROM users ORDER BY created_at ASC');
  }

  async findBySlug(slug) {
    return this.db.getOne('SELECT * FROM users WHERE slug = ?', [slug]);
  }

  async findById(id) {
    return this.db.getOne('SELECT * FROM users WHERE id = ?', [id]);
  }

  async findByEmail(email) {
    return this.db.getOne('SELECT * FROM users WHERE email = ?', [email]);
  }

  async findUniqueByEmail(email) {
    const users = await this.db.getAll('SELECT * FROM users WHERE email = ?', [email]);
    return users.length === 1 ? users[0] : null;
  }

  async create(data) {
    const { slug, name, admin_password, avatar_emoji, email, is_admin, can_use_ai } = data;
    const hashedPassword = await bcrypt.hash(admin_password, 10);

    await this.db.insert(
      `INSERT INTO users (slug, name, admin_password, avatar_emoji, email, is_admin, can_use_ai)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [slug, name, hashedPassword, avatar_emoji || '🎁', email || null, Boolean(is_admin), Boolean(can_use_ai)]
    );
    return this.findBySlug(slug);
  }

  /**
   * Seed a user from USERS: create it if missing. An existing user belongs to the
   * app, so a restart must not undo changes made there. Only two gaps are filled:
   * an email that was never set, and an admin when the database has none.
   */
  async seed(data) {
    const existing = await this.findBySlug(data.slug);
    if (!existing) return this.create(data);

    if (data.email && !existing.email && !existing.admin_email_override) {
      await this.db.run('UPDATE users SET email = ? WHERE id = ?', [data.email, existing.id]);
    }
    if (data.is_admin && !existing.is_admin && (await this.countAdmins()) === 0) {
      await this.updateAccess(existing.id, { is_admin: true });
    }
    return this.findById(existing.id);
  }

  async verifyPassword(user, password) {
    // Support both hashed and legacy plain-text passwords
    if (user.admin_password.startsWith('$2')) {
      return bcrypt.compare(password, user.admin_password);
    }
    // Legacy plain-text comparison
    return user.admin_password === password;
  }

  async updateProfile(id, data) {
    const { email, name, avatar_emoji, ai_language } = data;
    await this.db.run(
      `UPDATE users SET
         password_reset_hash = CASE WHEN email IS DISTINCT FROM ? THEN NULL ELSE password_reset_hash END,
         password_reset_expires_at = CASE WHEN email IS DISTINCT FROM ? THEN NULL ELSE password_reset_expires_at END,
         admin_email_override = CASE WHEN email IS DISTINCT FROM ? THEN TRUE ELSE admin_email_override END,
         email = ?, name = ?, avatar_emoji = ?, ai_language = ? WHERE id = ?`,
      [email || null, email || null, email || null, email || null, name, avatar_emoji, ai_language || null, id]
    );
  }

  async changePassword(id, newPassword) {
    const hashed = await bcrypt.hash(newPassword, 10);
    await this.db.run(
      `UPDATE users SET admin_password = ?, password_reset_hash = NULL,
         password_reset_expires_at = NULL, token_version = token_version + 1 WHERE id = ?`,
      [hashed, id]
    );
  }

  async updateAdminEmail(id, email) {
    const { changes } = await this.db.run(
      `UPDATE users SET
         password_reset_hash = CASE WHEN email IS DISTINCT FROM ? THEN NULL ELSE password_reset_hash END,
         password_reset_expires_at = CASE WHEN email IS DISTINCT FROM ? THEN NULL ELSE password_reset_expires_at END,
         email = ?, admin_email_override = TRUE
       WHERE id = ?`,
      [email, email, email, id]
    );
    return changes === 1 ? this.findById(id) : null;
  }

  async createPasswordReset(id) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = Date.now() + RESET_TTL_MS;
    const { changes } = await this.db.run(
      'UPDATE users SET password_reset_hash = ?, password_reset_expires_at = ? WHERE id = ?',
      [hashResetToken(token), expiresAt, id]
    );
    return changes === 1 ? { token, expiresAt: new Date(expiresAt).toISOString() } : null;
  }

  async resetPassword(token, password) {
    const tokenHash = hashResetToken(token);
    const user = await this.db.getOne(
      'SELECT id FROM users WHERE password_reset_hash = ? AND password_reset_expires_at > ?',
      [tokenHash, Date.now()]
    );
    if (!user) return false;

    const hashed = await bcrypt.hash(password, 10);
    const { changes } = await this.db.run(
      `UPDATE users SET admin_password = ?, password_reset_hash = NULL, password_reset_expires_at = NULL,
         token_version = token_version + 1
       WHERE id = ? AND password_reset_hash = ? AND password_reset_expires_at > ?`,
      [hashed, user.id, tokenHash, Date.now()]
    );
    return changes === 1;
  }

  async updateAccess(id, data) {
    const fields = [];
    const params = [];

    if (data.is_admin !== undefined) {
      fields.push('is_admin = ?');
      params.push(Boolean(data.is_admin));
    }
    if (data.can_use_ai !== undefined) {
      fields.push('can_use_ai = ?');
      params.push(Boolean(data.can_use_ai));
    }

    if (fields.length === 0) return this.findById(id);

    params.push(id);
    await this.db.run(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);
    return this.findById(id);
  }

  async countAdmins(excludeId = null) {
    const sql = excludeId
      ? 'SELECT COUNT(*) as count FROM users WHERE is_admin = ? AND id != ?'
      : 'SELECT COUNT(*) as count FROM users WHERE is_admin = ?';
    const params = excludeId ? [true, excludeId] : [true];
    const row = await this.db.getOne(sql, params);
    return Number(row?.count) || 0; // PostgreSQL COUNT is a BIGINT
  }
}

module.exports = UserModel;

// Gift Model - All database operations are async, using the DB adapter

const copyUrl = hash => (hash ? `/api/images/${hash}` : null);

class GiftModel {
  constructor(db) {
    this.db = db;
  }

  /**
   * Public form of a gift. `viewerId` is the logged-in member who reads it: only
   * they learn, by `reserved_by_me`, that the reservation is theirs.
   */
  sanitizeGift(gift, viewerId = null) {
    if (!gift) return null;
    const sanitized = { ...gift };
    delete sanitized.secret_code;
    // Everyone, the owner included, reads this response: never reveal the giver.
    delete sanitized.reserved_by;
    delete sanitized.reserved_by_user_id;
    delete sanitized.deleted_at;
    delete sanitized.image_hash;
    sanitized.image_copy_url = copyUrl(gift.image_hash);
    if (viewerId !== null && gift.reserved_by_user_id === viewerId) sanitized.reserved_by_me = true;
    sanitized.reserved = Boolean(sanitized.reserved);
    // Build display price: prefer structured fields, fall back to legacy text
    if (sanitized.price_amount != null) {
      const symbols = { EUR: '€', USD: '$', RSD: 'RSD' };
      const sym = symbols[sanitized.price_currency] || sanitized.price_currency || '';
      sanitized.price_display = `${sanitized.price_amount} ${sym}`.trim();
    } else {
      sanitized.price_display = sanitized.price || null;
    }
    return sanitized;
  }

  /**
   * Get all gifts with proper priority sorting via priorities table.
   * @param {number|null} userId - Filter by user ID (null = all gifts)
   */
  async findAll(userId = null) {
    const sql = `
      SELECT g.*, i.hash AS image_hash, COALESCE(g.price_amount * cr.rate_to_rsd, NULL) as price_rsd
      FROM gifts g
      LEFT JOIN priorities p ON g.priority_code = p.code
      LEFT JOIN currency_rates cr ON g.price_currency = cr.currency
      LEFT JOIN gift_images i ON i.url = g.image_url AND i.data IS NOT NULL
      WHERE g.deleted_at IS NULL ${userId !== null ? 'AND g.user_id = ?' : ''}
      ORDER BY COALESCE(p.sort_order, 99), g.created_at DESC
    `;
    const params = userId !== null ? [userId] : [];
    return this.db.getAll(sql, params);
  }

  /**
   * What the list of members shows about each wishlist: how many gifts are
   * available and pictures of the most wanted ones
   * (more than fit on the page, because pictures from shops often stop loading).
   * @returns {Promise<Map<number, { available_count: number, preview_images: string[] }>>}
   */
  async summarizeByUser(previewSize = 6) {
    const gifts = await this.db.getAll(`
      SELECT g.user_id, g.image_url, i.hash AS image_hash
      FROM gifts g
      LEFT JOIN gift_images i ON i.url = g.image_url AND i.data IS NOT NULL
      LEFT JOIN priorities p ON g.priority_code = p.code
      WHERE g.status = 'available' AND g.deleted_at IS NULL
      ORDER BY COALESCE(p.sort_order, 99), g.created_at DESC, g.id DESC
    `);
    const summaries = new Map();
    for (const { user_id, image_url, image_hash } of gifts) {
      const summary = summaries.get(user_id) || { available_count: 0, preview_images: [] };
      summary.available_count += 1;
      if (image_url && summary.preview_images.length < previewSize) summary.preview_images.push(copyUrl(image_hash) || image_url);
      summaries.set(user_id, summary);
    }
    return summaries;
  }

  async findById(id) {
    return this.db.getOne(
      `SELECT g.*, i.hash AS image_hash FROM gifts g
       LEFT JOIN gift_images i ON i.url = g.image_url AND i.data IS NOT NULL
       WHERE g.id = ? AND g.deleted_at IS NULL`,
      [id]
    );
  }

  async create(data) {
    const { name, description, category_code, priority_code, link, image_url, price, price_amount, price_currency, user_id } = data;

    const id = await this.db.insert(
      `INSERT INTO gifts (name, description, category_code, priority_code, link, image_url, price, price_amount, price_currency, user_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name || null, description || null, category_code || null, priority_code || null, link || null, image_url || null, price || null, price_amount ?? null, price_currency || 'EUR', user_id || null]
    );
    return this.findById(id);
  }

  /** Partial update: omitted fields keep their value, null or '' clears them. */
  async update(id, data) {
    const columns = ['name', 'description', 'category_code', 'priority_code', 'link', 'image_url', 'price', 'price_amount', 'price_currency'];
    const changed = columns.filter(column => data[column] !== undefined);
    if (changed.length > 0) {
      await this.db.run(
        `UPDATE gifts SET ${changed.map(column => `${column} = ?`).join(', ')} WHERE id = ?`,
        [...changed.map(column => (data[column] === '' ? null : data[column])), id]
      );
    }
    return this.findById(id);
  }

  /**
   * Delete a gift from the wishlist. If a member has reserved it, the row stays for
   * them only (see `findReservedBy`) until they dismiss it. Marking comes first: it
   * stops every other state change, so a simultaneous reservation cannot be lost.
   */
  async delete(id) {
    await this.db.run('UPDATE gifts SET deleted_at = CURRENT_TIMESTAMP WHERE id = ? AND deleted_at IS NULL', [id]);
    await this.db.run('DELETE FROM gifts WHERE id = ? AND deleted_at IS NOT NULL AND reserved_by_user_id IS NULL', [id]);
  }

  /** The giver has seen that the owner deleted the gift: remove it for good. */
  async dismissDeleted(id, memberId) {
    const { changes } = await this.db.run(
      'DELETE FROM gifts WHERE id = ? AND reserved_by_user_id = ? AND deleted_at IS NOT NULL',
      [id, memberId]
    );
    return changes === 1;
  }

  // State changes check the current state in the UPDATE itself, so of several
  // simultaneous requests only one can win. They return null when nothing changed.
  // A reservation is managed with its secret code or by the member who made it.

  async reserve(id, { secretCode, reservedBy, memberId }) {
    const { changes } = await this.db.run(
      `UPDATE gifts
       SET reserved = ?, secret_code = ?, reserved_by = ?, reserved_by_user_id = ?, reserved_at = CURRENT_TIMESTAMP, status = 'reserved'
       WHERE id = ? AND reserved = ? AND COALESCE(status, 'available') = 'available' AND deleted_at IS NULL`,
      [this._bool(true), secretCode ?? null, reservedBy || 'Аноним', memberId ?? null, id, this._bool(false)]
    );
    return changes === 1 ? this.findById(id) : null;
  }

  async unreserve(id, { secretCode, memberId }) {
    const { changes } = await this.db.run(
      `UPDATE gifts
       SET reserved = ?, secret_code = NULL, reserved_by = NULL, reserved_by_user_id = NULL, reserved_at = NULL, status = 'available'
       WHERE id = ? AND reserved = ? AND (secret_code = ? OR reserved_by_user_id = ?) AND status <> 'gifted' AND deleted_at IS NULL`,
      [this._bool(false), id, this._bool(true), secretCode ?? null, memberId ?? null]
    );
    return changes === 1 ? this.findById(id) : null;
  }

  /** Link a reservation made earlier with a secret code to the member who knows the code. */
  async claim(id, secretCode, memberId) {
    const { changes } = await this.db.run(
      `UPDATE gifts SET reserved_by_user_id = ?
       WHERE id = ? AND reserved = ? AND secret_code = ? AND reserved_by_user_id IS NULL AND status <> 'gifted' AND deleted_at IS NULL`,
      [memberId, id, this._bool(true), secretCode]
    );
    return changes === 1 ? this.findById(id) : null;
  }

  /** Gifts that a member reserved, with the owners of the wishlists. `deleted`: the owner has deleted it. */
  async findReservedBy(memberId) {
    const rows = await this.db.getAll(
      `SELECT g.*, i.hash AS image_hash, u.slug AS owner_slug, u.name AS owner_name, u.avatar_emoji AS owner_emoji
       FROM gifts g JOIN users u ON u.id = g.user_id
       LEFT JOIN gift_images i ON i.url = g.image_url AND i.data IS NOT NULL
       WHERE g.reserved_by_user_id = ?
       ORDER BY g.reserved_at DESC, g.id DESC`,
      [memberId]
    );
    return rows.map(({ owner_slug, owner_name, owner_emoji, ...gift }) => ({
      ...this.sanitizeGift(gift, memberId),
      deleted: Boolean(gift.deleted_at),
      owner: { slug: owner_slug, name: owner_name, avatar_emoji: owner_emoji }
    }));
  }

  async markPurchased(id, { secretCode, memberId }) {
    const { changes } = await this.db.run(
      "UPDATE gifts SET status = 'purchased' WHERE id = ? AND reserved = ? AND (secret_code = ? OR reserved_by_user_id = ?) AND status <> 'gifted' AND deleted_at IS NULL",
      [id, this._bool(true), secretCode ?? null, memberId ?? null]
    );
    return changes === 1 ? this.findById(id) : null;
  }

  _bool(value) {
    return this.db.dialect === 'postgres' ? value : Number(value);
  }

  async markGifted(id) {
    await this.db.run("UPDATE gifts SET status = 'gifted' WHERE id = ? AND deleted_at IS NULL", [id]);
    return this.findById(id);
  }

  async countAll() {
    const row = await this.db.getOne('SELECT COUNT(*) as count FROM gifts WHERE deleted_at IS NULL');
    return Number(row?.count) || 0;
  }

  async assignOrphans(userId) {
    const row = await this.db.getOne('SELECT COUNT(*) as count FROM gifts WHERE user_id IS NULL');
    const orphanCount = Number(row?.count) || 0;
    if (orphanCount > 0) {
      await this.db.run('UPDATE gifts SET user_id = ? WHERE user_id IS NULL', [userId]);
    }
    return orphanCount;
  }
}

module.exports = GiftModel;

// Gift Model - All database operations are async, using the DB adapter

class GiftModel {
  constructor(db) {
    this.db = db;
  }

  sanitizeGift(gift) {
    if (!gift) return null;
    const sanitized = { ...gift };
    delete sanitized.secret_code;
    // Everyone, the owner included, reads this response: never reveal the giver.
    delete sanitized.reserved_by;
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
      SELECT g.*, COALESCE(g.price_amount * cr.rate_to_rsd, NULL) as price_rsd
      FROM gifts g
      LEFT JOIN priorities p ON g.priority_code = p.code
      LEFT JOIN currency_rates cr ON g.price_currency = cr.currency
      ${userId !== null ? 'WHERE g.user_id = ?' : ''}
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
      SELECT g.user_id, g.image_url
      FROM gifts g
      LEFT JOIN priorities p ON g.priority_code = p.code
      WHERE g.status = 'available'
      ORDER BY COALESCE(p.sort_order, 99), g.created_at DESC, g.id DESC
    `);
    const summaries = new Map();
    for (const { user_id, image_url } of gifts) {
      const summary = summaries.get(user_id) || { available_count: 0, preview_images: [] };
      summary.available_count += 1;
      if (image_url && summary.preview_images.length < previewSize) summary.preview_images.push(image_url);
      summaries.set(user_id, summary);
    }
    return summaries;
  }

  async findById(id) {
    return this.db.getOne('SELECT * FROM gifts WHERE id = ?', [id]);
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

  async delete(id) {
    await this.db.run('DELETE FROM gifts WHERE id = ?', [id]);
  }

  // State changes check the current state in the UPDATE itself, so of several
  // simultaneous requests only one can win. They return null when nothing changed.

  async reserve(id, secretCode, reservedBy) {
    const { changes } = await this.db.run(
      `UPDATE gifts
       SET reserved = ?, secret_code = ?, reserved_by = ?, reserved_at = CURRENT_TIMESTAMP, status = 'reserved'
       WHERE id = ? AND reserved = ? AND COALESCE(status, 'available') = 'available'`,
      [this._bool(true), secretCode, reservedBy || 'Аноним', id, this._bool(false)]
    );
    return changes === 1 ? this.findById(id) : null;
  }

  async unreserve(id, secretCode) {
    const { changes } = await this.db.run(
      `UPDATE gifts
       SET reserved = ?, secret_code = NULL, reserved_by = NULL, reserved_at = NULL, status = 'available'
       WHERE id = ? AND reserved = ? AND secret_code = ? AND status <> 'gifted'`,
      [this._bool(false), id, this._bool(true), secretCode]
    );
    return changes === 1 ? this.findById(id) : null;
  }

  async markPurchased(id, secretCode) {
    const { changes } = await this.db.run(
      "UPDATE gifts SET status = 'purchased' WHERE id = ? AND reserved = ? AND secret_code = ? AND status <> 'gifted'",
      [id, this._bool(true), secretCode]
    );
    return changes === 1 ? this.findById(id) : null;
  }

  _bool(value) {
    return this.db.dialect === 'postgres' ? value : Number(value);
  }

  async markGifted(id) {
    await this.db.run("UPDATE gifts SET status = 'gifted' WHERE id = ?", [id]);
    return this.findById(id);
  }

  async countAll() {
    const row = await this.db.getOne('SELECT COUNT(*) as count FROM gifts');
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

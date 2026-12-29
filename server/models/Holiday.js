const MAX_PER_USER = 20;

/** Yearly dates of members. Only members see them, never guests with a link. */
class HolidayModel {
  constructor(db) {
    this.db = db;
  }

  async findByUser(userId) {
    return this.db.getAll('SELECT id, title, month, day FROM holidays WHERE user_id = ? ORDER BY month, day, id', [userId]);
  }

  /** @returns {Promise<Map<number, { id: number, title: string|null, month: number, day: number }[]>>} */
  async findAllByUser() {
    const rows = await this.db.getAll('SELECT id, user_id, title, month, day FROM holidays ORDER BY month, day, id');
    const byUser = new Map();
    for (const { user_id, ...holiday } of rows) {
      byUser.set(user_id, [...(byUser.get(user_id) || []), holiday]);
    }
    return byUser;
  }

  /** Returns null when the member already has the maximum number of dates. */
  async create(userId, { title, month, day }) {
    const row = await this.db.getOne('SELECT COUNT(*) AS count FROM holidays WHERE user_id = ?', [userId]);
    if (Number(row.count) >= MAX_PER_USER) return null;
    const id = await this.db.insert(
      'INSERT INTO holidays (user_id, title, month, day) VALUES (?, ?, ?, ?)',
      [userId, title || null, month, day]
    );
    return { id, title: title || null, month, day };
  }

  async delete(id, userId) {
    const { changes } = await this.db.run('DELETE FROM holidays WHERE id = ? AND user_id = ?', [id, userId]);
    return changes === 1;
  }
}

module.exports = HolidayModel;

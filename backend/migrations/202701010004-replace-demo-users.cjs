'use strict';

const path = require('node:path');
const bcrypt = require('bcrypt');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const ADMIN_ID = '10000000-0000-4000-8000-000000000001';

module.exports = {
  async up(queryInterface) {
    const newEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const rawPassword = process.env.ADMIN_PASSWORD;
    if (!newEmail || !rawPassword) {
      return;
    }

    const now = new Date();
    await queryInterface.sequelize.transaction(async (transaction) => {
      const [conflicts] = await queryInterface.sequelize.query(
        'SELECT id FROM users WHERE email = :newEmail AND id <> :id LIMIT 1',
        { replacements: { newEmail, id: ADMIN_ID }, transaction }
      );
      if (conflicts.length === 0) {
        const hash = await bcrypt.hash(rawPassword, 10);
        await queryInterface.sequelize.query(
          `UPDATE users
           SET email = :newEmail,
               password_hash = :hash,
               status = 'ACTIVE',
               failed_login_attempts = 0,
               locked_until = NULL,
               email_verified_at = COALESCE(email_verified_at, :now),
               updated_at = :now
           WHERE id = :id`,
          { replacements: { id: ADMIN_ID, newEmail, hash, now }, transaction }
        );
      }

      await queryInterface.sequelize.query(
        `UPDATE refresh_tokens
         SET revoked_at = :now, revoked_reason = 'ACCOUNT_CREDENTIALS_UPDATED'
         WHERE user_id = :id AND revoked_at IS NULL`,
        { replacements: { id: ADMIN_ID, now }, transaction }
      );
    });
  },

  async down() {
    // Non-destructive admin credential sync migration.
  }
};

'use strict';

const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const ADMIN_ID = '10000000-0000-4000-8000-000000000001';
const LEGACY_NON_ADMIN_IDS = [
  '10000000-0000-4000-8000-000000000002',
  '10000000-0000-4000-8000-000000000003',
  '10000000-0000-4000-8000-000000000004'
];

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();

    await queryInterface.sequelize.transaction(async (transaction) => {
      const [admins] = await queryInterface.sequelize.query(
        'SELECT id FROM users WHERE id = :adminId LIMIT 1',
        { replacements: { adminId: ADMIN_ID }, transaction }
      );

      if (admins.length > 0) {
        await queryInterface.sequelize.query(
          `UPDATE bus_operators
           SET owner_user_id = :adminId,
               contact_email = COALESCE(NULLIF(:adminEmail, ''), contact_email),
               updated_at = :now
           WHERE owner_user_id IN (:legacyIds)`,
          {
            replacements: { adminId: ADMIN_ID, adminEmail, legacyIds: LEGACY_NON_ADMIN_IDS, now },
            transaction
          }
        );

        await queryInterface.sequelize.query(
          `UPDATE fare_versions
           SET created_by = :adminId, updated_at = :now
           WHERE created_by IN (:legacyIds)`,
          {
            replacements: { adminId: ADMIN_ID, legacyIds: LEGACY_NON_ADMIN_IDS, now },
            transaction
          }
        );
      }

      await queryInterface.sequelize.query(
        `UPDATE trips SET inspector_user_id = NULL, updated_at = :now
         WHERE inspector_user_id IN (:legacyIds)`,
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS, now }, transaction }
      );

      await queryInterface.sequelize.query(
        'DELETE FROM ticket_validations WHERE inspector_id IN (:legacyIds) OR ticket_id IN (SELECT id FROM tickets WHERE user_id IN (:legacyIds) OR booking_id IN (SELECT id FROM bookings WHERE user_id IN (:legacyIds)))',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM pass_usage WHERE inspector_id IN (:legacyIds) OR bus_pass_id IN (SELECT id FROM bus_passes WHERE user_id IN (:legacyIds))',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM tickets WHERE user_id IN (:legacyIds) OR booking_id IN (SELECT id FROM bookings WHERE user_id IN (:legacyIds))',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM refunds WHERE requested_by IN (:legacyIds) OR reviewed_by IN (:legacyIds) OR booking_id IN (SELECT id FROM bookings WHERE user_id IN (:legacyIds)) OR payment_id IN (SELECT id FROM payments WHERE user_id IN (:legacyIds))',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM payments WHERE user_id IN (:legacyIds) OR booking_id IN (SELECT id FROM bookings WHERE user_id IN (:legacyIds)) OR bus_pass_id IN (SELECT id FROM bus_passes WHERE user_id IN (:legacyIds))',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM bus_passes WHERE user_id IN (:legacyIds)',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM booking_seats WHERE booking_id IN (SELECT id FROM bookings WHERE user_id IN (:legacyIds))',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        `UPDATE trip_seats SET status = 'AVAILABLE', reserved_by_booking_id = NULL, reserved_until = NULL
         WHERE reserved_by_booking_id IN (SELECT id FROM bookings WHERE user_id IN (:legacyIds))`,
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM bookings WHERE user_id IN (:legacyIds)',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM operator_staff WHERE user_id IN (:legacyIds)',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM idempotency_records WHERE user_id IN (:legacyIds)',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM notifications WHERE user_id IN (:legacyIds)',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM refresh_tokens WHERE user_id IN (:legacyIds)',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM support_tickets WHERE user_id IN (:legacyIds)',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM audit_logs WHERE actor_user_id IN (:legacyIds)',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
      await queryInterface.sequelize.query(
        'DELETE FROM users WHERE id IN (:legacyIds)',
        { replacements: { legacyIds: LEGACY_NON_ADMIN_IDS }, transaction }
      );
    });
  },

  async down() {
    // Legacy default non-admin accounts are permanently removed; only Admin is bootstrapped.
  }
};

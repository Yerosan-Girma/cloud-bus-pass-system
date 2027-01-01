import bcrypt from 'bcrypt';
import { env } from '../config/environment.js';
import { sequelize, User, SystemMeta } from '../models/index.js';
import { USER_ROLES, USER_STATUS } from '../constants/index.js';

const ADMIN_ID = '10000000-0000-4000-8000-000000000001';

export async function bootstrapAdminAccount() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be configured before running bootstrap-admin.');
  }
  if (env.isProduction && password.length < 10) {
    throw new Error('ADMIN_PASSWORD must be at least 10 characters in production.');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date();
  let created = false;

  await sequelize.transaction(async (transaction) => {
    await SystemMeta.findOrCreate({
      where: { key: 'schema_phase' },
      defaults: { value: 'phase-2a-auth-and-schema' },
      transaction
    });

    const existing =
      (await User.findByPk(ADMIN_ID, { transaction })) ||
      (await User.findOne({ where: { email }, transaction }));

    if (!existing) {
      await User.create(
        {
          id: ADMIN_ID,
          email,
          fullName: 'System Administrator',
          role: USER_ROLES.ADMIN,
          status: USER_STATUS.ACTIVE,
          passwordHash,
          emailVerifiedAt: now
        },
        { transaction }
      );
      created = true;
    } else {
      existing.email = email;
      existing.passwordHash = passwordHash;
      existing.role = USER_ROLES.ADMIN;
      existing.status = USER_STATUS.ACTIVE;
      existing.failedLoginAttempts = 0;
      existing.lockedUntil = null;
      existing.emailVerifiedAt = existing.emailVerifiedAt || now;
      await existing.save({ transaction });
    }
  });

  console.log(
    created
      ? `[bootstrap-admin] Created ADMIN account (${email}). Zero sample users or demo trips inserted.`
      : `[bootstrap-admin] Synchronized ADMIN account (${email}). Existing data preserved.`
  );
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('bootstrapAdmin.js')) {
  bootstrapAdminAccount()
    .then(() => sequelize.close())
    .catch(async (err) => {
      console.error('[bootstrap-admin] Failed:', err.message);
      await sequelize.close().catch(() => {});
      process.exit(1);
    });
}

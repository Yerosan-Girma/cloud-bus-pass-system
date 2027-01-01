import { bootstrapAdminAccount } from '../backend/src/scripts/bootstrapAdmin.js';
import { sequelize } from '../backend/src/models/index.js';

bootstrapAdminAccount()
  .then(() => sequelize.close())
  .catch(async (err) => {
    console.error('[bootstrap-admin] Failed:', err.message);
    await sequelize.close().catch(() => {});
    process.exit(1);
  });

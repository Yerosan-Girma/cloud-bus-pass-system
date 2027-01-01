const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

function resolveDatabaseUrl() {
  if (process.env.DB_HOST && process.env.DB_NAME && process.env.DB_USER) {
    const user = encodeURIComponent(process.env.DB_USER);
    const pass = encodeURIComponent(process.env.DB_PASSWORD || '');
    const host = process.env.DB_HOST;
    const port = process.env.DB_PORT || '5432';
    const name = encodeURIComponent(process.env.DB_NAME);
    return `postgresql://${user}:${pass}@${host}:${port}/${name}`;
  }
  return (
    process.env.DATABASE_URL ||
    'postgresql://postgres:local_password@localhost:5432/Ticket'
  );
}

const databaseUrl = process.env.DIRECT_DATABASE_URL || resolveDatabaseUrl();
const rejectUnauthorized = process.env.PG_SSL_REJECT_UNAUTHORIZED !== 'false';

module.exports = {
  development: {
    url: databaseUrl,
    dialect: 'postgres'
  },
  test: {
    url: process.env.TEST_DATABASE_URL || databaseUrl,
    dialect: 'postgres',
    logging: false
  },
  production: {
    url: databaseUrl,
    dialect: 'postgres',
    dialectOptions: {
      ssl: {
        require: true,
        rejectUnauthorized
      }
    }
  }
};

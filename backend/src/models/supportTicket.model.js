import { DataTypes as T } from 'sequelize';
import { sequelize } from '../config/database.js';

export const SupportTicket = sequelize.define('SupportTicket', {
  id: { type: T.UUID, primaryKey: true, defaultValue: T.UUIDV4 },
  userId: T.UUID,
  name: T.STRING,
  email: T.STRING,
  subject: T.STRING,
  category: T.STRING,
  message: T.TEXT,
  status: { type: T.STRING, defaultValue: 'OPEN' },
  replies: { type: T.JSONB, defaultValue: [] }
}, { underscored: true, tableName: 'support_tickets' });

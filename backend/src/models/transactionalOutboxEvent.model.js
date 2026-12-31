import { DataTypes } from 'sequelize';

export function defineTransactionalOutboxEventModel(sequelize) {
  return sequelize.define(
    'TransactionalOutboxEvent',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      aggregateType: { type: DataTypes.STRING(60), allowNull: false },
      aggregateId: { type: DataTypes.STRING(128), allowNull: false },
      eventType: { type: DataTypes.STRING(80), allowNull: false },
      payload: { type: DataTypes.JSONB, allowNull: false },
      correlationId: { type: DataTypes.STRING(128), allowNull: true },
      status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'PENDING' },
      attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      nextAttemptAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
      lastError: { type: DataTypes.TEXT, allowNull: true },
      publishedAt: { type: DataTypes.DATE, allowNull: true }
    },
    {
      tableName: 'transactional_outbox_events',
      timestamps: true,
      underscored: true
    }
  );
}

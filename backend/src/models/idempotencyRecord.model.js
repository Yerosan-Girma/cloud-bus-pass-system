import { DataTypes } from 'sequelize';

export function defineIdempotencyRecordModel(sequelize) {
  return sequelize.define(
    'IdempotencyRecord',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      idempotencyKey: { type: DataTypes.STRING(128), allowNull: false },
      scope: { type: DataTypes.STRING(120), allowNull: false },
      userId: { type: DataTypes.UUID, allowNull: true },
      requestHash: { type: DataTypes.STRING(128), allowNull: false },
      responseStatus: { type: DataTypes.INTEGER, allowNull: true },
      responseBody: { type: DataTypes.JSONB, allowNull: true },
      lockedUntil: { type: DataTypes.DATE, allowNull: true },
      expiresAt: { type: DataTypes.DATE, allowNull: false }
    },
    {
      tableName: 'idempotency_records',
      timestamps: true,
      underscored: true
    }
  );
}

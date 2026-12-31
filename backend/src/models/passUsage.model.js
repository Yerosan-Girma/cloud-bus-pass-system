import { DataTypes } from 'sequelize';

export function definePassUsageModel(sequelize) {
  return sequelize.define(
    'PassUsage',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      busPassId: { type: DataTypes.UUID, allowNull: false },
      tripId: { type: DataTypes.UUID, allowNull: true },
      inspectorId: { type: DataTypes.UUID, allowNull: false },
      idempotencyKey: { type: DataTypes.STRING(128), allowNull: true, unique: true },
      ridesDeducted: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
      usedAt: { type: DataTypes.DATE, allowNull: false }
    },
    {
      tableName: 'pass_usage',
      timestamps: true,
      underscored: true
    }
  );
}

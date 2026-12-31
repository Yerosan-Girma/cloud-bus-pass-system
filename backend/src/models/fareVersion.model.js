import { DataTypes } from 'sequelize';

export function defineFareVersionModel(sequelize) {
  return sequelize.define(
    'FareVersion',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      fareRuleId: { type: DataTypes.UUID, allowNull: false },
      versionNumber: { type: DataTypes.INTEGER, allowNull: false },
      baseFareMinor: { type: DataTypes.BIGINT, allowNull: false },
      discountMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      serviceFeeMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      finalFareMinor: { type: DataTypes.BIGINT, allowNull: false },
      currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'ETB' },
      effectiveFrom: { type: DataTypes.DATE, allowNull: false },
      effectiveTo: { type: DataTypes.DATE, allowNull: true },
      createdBy: { type: DataTypes.UUID, allowNull: false }
    },
    {
      tableName: 'fare_versions',
      timestamps: true,
      underscored: true
    }
  );
}

import { DataTypes } from 'sequelize';

export function defineFareRuleModel(sequelize) {
  return sequelize.define(
    'FareRule',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      operatorId: { type: DataTypes.UUID, allowNull: false },
      routeId: { type: DataTypes.UUID, allowNull: false },
      seatType: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'REGULAR' },
      currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'ETB' },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
    },
    {
      tableName: 'fare_rules',
      timestamps: true,
      underscored: true
    }
  );
}

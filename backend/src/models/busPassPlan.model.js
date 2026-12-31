import { DataTypes } from 'sequelize';

export function defineBusPassPlanModel(sequelize) {
  return sequelize.define(
    'BusPassPlan',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      operatorId: { type: DataTypes.UUID, allowNull: true },
      routeId: { type: DataTypes.UUID, allowNull: true },
      name: { type: DataTypes.STRING(150), allowNull: false },
      code: { type: DataTypes.STRING(50), allowNull: false, unique: true },
      planType: { type: DataTypes.STRING(30), allowNull: false },
      priceMinor: { type: DataTypes.BIGINT, allowNull: false },
      currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'ETB' },
      validityDays: { type: DataTypes.INTEGER, allowNull: false },
      maxRides: { type: DataTypes.INTEGER, allowNull: true },
      activationMode: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'ON_PURCHASE' },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
    },
    {
      tableName: 'bus_pass_plans',
      timestamps: true,
      underscored: true
    }
  );
}

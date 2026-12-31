import { DataTypes } from 'sequelize';

export function defineRouteModel(sequelize) {
  return sequelize.define(
    'Route',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      operatorId: { type: DataTypes.UUID, allowNull: false },
      originStationId: { type: DataTypes.UUID, allowNull: false },
      destinationStationId: { type: DataTypes.UUID, allowNull: false },
      routeCode: { type: DataTypes.STRING(40), allowNull: false },
      name: { type: DataTypes.STRING(180), allowNull: false },
      distanceKm: { type: DataTypes.DECIMAL(8, 2), allowNull: false },
      estimatedDurationMinutes: { type: DataTypes.INTEGER, allowNull: false },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
    },
    {
      tableName: 'routes',
      timestamps: true,
      underscored: true
    }
  );
}

import { DataTypes } from 'sequelize';

export function defineTripModel(sequelize) {
  return sequelize.define(
    'Trip',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      operatorId: { type: DataTypes.UUID, allowNull: false },
      routeId: { type: DataTypes.UUID, allowNull: false },
      busId: { type: DataTypes.UUID, allowNull: false },
      inspectorUserId: { type: DataTypes.UUID, allowNull: true },
      departureTime: { type: DataTypes.DATE, allowNull: false },
      arrivalTime: { type: DataTypes.DATE, allowNull: false },
      status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'SCHEDULED' },
      availableSeats: { type: DataTypes.INTEGER, allowNull: false },
      cancellationReason: { type: DataTypes.STRING(255), allowNull: true }
    },
    {
      tableName: 'trips',
      timestamps: true,
      underscored: true
    }
  );
}

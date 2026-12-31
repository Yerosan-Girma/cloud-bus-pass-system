import { DataTypes } from 'sequelize';

export function defineTripSeatModel(sequelize) {
  return sequelize.define(
    'TripSeat',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      tripId: { type: DataTypes.UUID, allowNull: false },
      busSeatId: { type: DataTypes.UUID, allowNull: false },
      seatNumber: { type: DataTypes.STRING(16), allowNull: false },
      seatType: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'REGULAR' },
      status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'AVAILABLE' },
      reservedByBookingId: { type: DataTypes.UUID, allowNull: true },
      reservedUntil: { type: DataTypes.DATE, allowNull: true },
      version: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
    },
    {
      tableName: 'trip_seats',
      timestamps: true,
      underscored: true
    }
  );
}

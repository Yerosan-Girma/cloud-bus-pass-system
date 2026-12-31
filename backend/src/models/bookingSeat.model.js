import { DataTypes } from 'sequelize';

export function defineBookingSeatModel(sequelize) {
  return sequelize.define(
    'BookingSeat',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      bookingId: { type: DataTypes.UUID, allowNull: false },
      tripId: { type: DataTypes.UUID, allowNull: false },
      tripSeatId: { type: DataTypes.UUID, allowNull: false },
      travelerName: DataTypes.STRING(150),
      travelerPhone: DataTypes.STRING(32),
      seatNumber: { type: DataTypes.STRING(16), allowNull: false },
      unitFareMinor: { type: DataTypes.BIGINT, allowNull: false },
      isActiveLock: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
    },
    {
      tableName: 'booking_seats',
      timestamps: true,
      underscored: true
    }
  );
}

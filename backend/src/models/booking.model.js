import { DataTypes } from 'sequelize';

export function defineBookingModel(sequelize) {
  return sequelize.define(
    'Booking',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      bookingReference: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      tripId: { type: DataTypes.UUID, allowNull: false },
      fareVersionId: { type: DataTypes.UUID, allowNull: false },
      passengerName: { type: DataTypes.STRING(150), allowNull: false },
      passengerPhone: { type: DataTypes.STRING(32), allowNull: false },
      passengerEmail: { type: DataTypes.STRING(255), allowNull: false },
      seatCount: { type: DataTypes.INTEGER, allowNull: false },
      baseAmountMinor: { type: DataTypes.BIGINT, allowNull: false },
      discountAmountMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      serviceFeeAmountMinor: { type: DataTypes.BIGINT, allowNull: false, defaultValue: 0 },
      totalAmountMinor: { type: DataTypes.BIGINT, allowNull: false },
      currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'ETB' },
      fareSnapshot: { type: DataTypes.JSONB, allowNull: false },
      status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'PENDING_PAYMENT' },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
      confirmedAt: { type: DataTypes.DATE, allowNull: true },
      cancelledAt: { type: DataTypes.DATE, allowNull: true },
      idempotencyKey: { type: DataTypes.STRING(128), allowNull: true, unique: true }
    },
    {
      tableName: 'bookings',
      timestamps: true,
      underscored: true
    }
  );
}

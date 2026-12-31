import { DataTypes } from 'sequelize';

export function defineRefundModel(sequelize) {
  return sequelize.define(
    'Refund',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      refundReference: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      bookingId: { type: DataTypes.UUID, allowNull: false },
      paymentId: { type: DataTypes.UUID, allowNull: false },
      requestedBy: { type: DataTypes.UUID, allowNull: false },
      reviewedBy: { type: DataTypes.UUID, allowNull: true },
      amountMinor: { type: DataTypes.BIGINT, allowNull: false },
      currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'ETB' },
      reason: { type: DataTypes.STRING(500), allowNull: false },
      status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'REQUESTED' },
      providerRefundRef: { type: DataTypes.STRING(128), allowNull: true },
      processedAt: { type: DataTypes.DATE, allowNull: true }
    },
    {
      tableName: 'refunds',
      timestamps: true,
      underscored: true
    }
  );
}

import { DataTypes } from 'sequelize';

export function definePaymentModel(sequelize) {
  return sequelize.define(
    'Payment',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      paymentReference: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      bookingId: { type: DataTypes.UUID, allowNull: true },
      busPassId: { type: DataTypes.UUID, allowNull: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      provider: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'mock' },
      providerTransactionRef: { type: DataTypes.STRING(128), allowNull: true, unique: true },
      amountMinor: { type: DataTypes.BIGINT, allowNull: false },
      currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'ETB' },
      status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'INITIATED' },
      idempotencyKey: { type: DataTypes.STRING(128), allowNull: false, unique: true },
      receiptS3Key: { type: DataTypes.STRING(255), allowNull: true },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      paidAt: { type: DataTypes.DATE, allowNull: true }
    },
    {
      tableName: 'payments',
      timestamps: true,
      underscored: true
    }
  );
}

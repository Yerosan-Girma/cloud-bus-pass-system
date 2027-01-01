import { DataTypes } from 'sequelize';

export function defineBusPassModel(sequelize) {
  const BusPass = sequelize.define(
    'BusPass',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      passReference: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      planId: { type: DataTypes.UUID, allowNull: false },
      userId: { type: DataTypes.UUID, allowNull: false },
      operatorId: { type: DataTypes.UUID, allowNull: true },
      routeId: { type: DataTypes.UUID, allowNull: true },
      tokenId: { type: DataTypes.STRING(128), allowNull: false, unique: true },
      qrTokenHash: { type: DataTypes.STRING(128), allowNull: false },
      documentS3Key: { type: DataTypes.STRING(255), allowNull: true },
      remainingRides: { type: DataTypes.INTEGER, allowNull: true },
      status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'INACTIVE' },
      activatedAt: { type: DataTypes.DATE, allowNull: true },
      expiresAt: { type: DataTypes.DATE, allowNull: true },
      lastUsedAt: { type: DataTypes.DATE, allowNull: true }
    },
    {
      tableName: 'bus_passes',
      timestamps: true,
      underscored: true
    }
  );

  // Never serialize server-side verification secrets outside signed QR payloads
  BusPass.prototype.toJSON = function toJSON() {
    const values = { ...this.get() };
    delete values.qrTokenHash;
    delete values.tokenId;
    return values;
  };

  return BusPass;
}

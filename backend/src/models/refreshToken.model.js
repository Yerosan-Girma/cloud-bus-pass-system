import { DataTypes } from 'sequelize';

export function defineRefreshTokenModel(sequelize) {
  return sequelize.define(
    'RefreshToken',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      tokenHash: { type: DataTypes.STRING(128), allowNull: false, unique: true },
      familyId: { type: DataTypes.UUID, allowNull: false },
      replacedByTokenId: { type: DataTypes.UUID, allowNull: true },
      revokedAt: { type: DataTypes.DATE, allowNull: true },
      revokedReason: { type: DataTypes.STRING(100), allowNull: true },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
      ipAddress: { type: DataTypes.STRING(64), allowNull: true },
      userAgent: { type: DataTypes.STRING(512), allowNull: true }
    },
    {
      tableName: 'refresh_tokens',
      timestamps: true,
      underscored: true
    }
  );
}

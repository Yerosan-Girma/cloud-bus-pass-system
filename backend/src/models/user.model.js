import { DataTypes } from 'sequelize';

export function defineUserModel(sequelize) {
  return sequelize.define(
    'User',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
      phone: { type: DataTypes.STRING(32), allowNull: true, unique: true },
      passwordHash: { type: DataTypes.STRING(255), allowNull: false },
      fullName: { type: DataTypes.STRING(150), allowNull: false },
      role: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'PASSENGER' },
      status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'ACTIVE' },
      verificationHash: { type: DataTypes.STRING(64), allowNull: true },
      verificationExpiresAt: { type: DataTypes.DATE, allowNull: true },
      emailVerifiedAt: { type: DataTypes.DATE, allowNull: true },
      passwordResetTokenHash: { type: DataTypes.STRING(128), allowNull: true },
      passwordResetExpiresAt: { type: DataTypes.DATE, allowNull: true },
      failedLoginAttempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      lockedUntil: { type: DataTypes.DATE, allowNull: true },
      lastLoginAt: { type: DataTypes.DATE, allowNull: true }
    },
    {
      tableName: 'users',
      timestamps: true,
      underscored: true,
      defaultScope: {
        attributes: { exclude: ['passwordHash', 'passwordResetTokenHash', 'verificationHash', 'verificationExpiresAt'] }
      },
      scopes: {
        withSecrets: { attributes: {} }
      }
    }
  );
}

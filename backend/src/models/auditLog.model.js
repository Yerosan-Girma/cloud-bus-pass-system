import { DataTypes } from 'sequelize';

export function defineAuditLogModel(sequelize) {
  return sequelize.define(
    'AuditLog',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      actorUserId: { type: DataTypes.UUID, allowNull: true },
      actorRole: { type: DataTypes.STRING(30), allowNull: true },
      action: { type: DataTypes.STRING(80), allowNull: false },
      entityType: { type: DataTypes.STRING(60), allowNull: false },
      entityId: { type: DataTypes.STRING(128), allowNull: true },
      beforeState: { type: DataTypes.JSONB, allowNull: true },
      afterState: { type: DataTypes.JSONB, allowNull: true },
      ipAddress: { type: DataTypes.STRING(64), allowNull: true },
      userAgent: { type: DataTypes.STRING(512), allowNull: true },
      correlationId: { type: DataTypes.STRING(128), allowNull: true }
    },
    {
      tableName: 'audit_logs',
      timestamps: true,
      underscored: true
    }
  );
}

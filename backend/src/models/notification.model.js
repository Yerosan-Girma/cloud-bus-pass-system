import { DataTypes } from 'sequelize';

export function defineNotificationModel(sequelize) {
  return sequelize.define(
    'Notification',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      userId: { type: DataTypes.UUID, allowNull: false },
      channel: { type: DataTypes.STRING(20), allowNull: false, defaultValue: 'IN_APP' },
      eventType: { type: DataTypes.STRING(60), allowNull: false },
      title: { type: DataTypes.STRING(200), allowNull: false },
      message: { type: DataTypes.TEXT, allowNull: false },
      metadata: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      isRead: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
      readAt: { type: DataTypes.DATE, allowNull: true },
      dispatchedAt: { type: DataTypes.DATE, allowNull: true }
    },
    {
      tableName: 'notifications',
      timestamps: true,
      underscored: true
    }
  );
}

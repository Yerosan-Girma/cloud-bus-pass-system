import { DataTypes } from 'sequelize';

export function defineSystemMetaModel(sequelize) {
  return sequelize.define(
    'SystemMeta',
    {
      key: {
        type: DataTypes.STRING(100),
        primaryKey: true,
        allowNull: false
      },
      value: {
        type: DataTypes.STRING(255),
        allowNull: false
      }
    },
    {
      tableName: 'system_meta',
      timestamps: true,
      underscored: true
    }
  );
}

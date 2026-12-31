import { DataTypes } from 'sequelize';

export function defineStationModel(sequelize) {
  return sequelize.define(
    'Station',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      name: { type: DataTypes.STRING(150), allowNull: false },
      city: { type: DataTypes.STRING(100), allowNull: false },
      code: { type: DataTypes.STRING(32), allowNull: false, unique: true },
      address: { type: DataTypes.STRING(255), allowNull: true },
      latitude: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
      longitude: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
    },
    {
      tableName: 'stations',
      timestamps: true,
      underscored: true
    }
  );
}

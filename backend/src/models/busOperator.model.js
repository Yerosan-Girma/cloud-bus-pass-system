import { DataTypes } from 'sequelize';

export function defineBusOperatorModel(sequelize) {
  return sequelize.define(
    'BusOperator',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      ownerUserId: { type: DataTypes.UUID, allowNull: false },
      name: { type: DataTypes.STRING(160), allowNull: false },
      code: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      contactEmail: { type: DataTypes.STRING(255), allowNull: false },
      contactPhone: { type: DataTypes.STRING(32), allowNull: false },
      licenseNumber: { type: DataTypes.STRING(80), allowNull: false, unique: true },
      logoS3Key: { type: DataTypes.STRING(255), allowNull: true },
      status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'ACTIVE' }
    },
    {
      tableName: 'bus_operators',
      timestamps: true,
      underscored: true
    }
  );
}

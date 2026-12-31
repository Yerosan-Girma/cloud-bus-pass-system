import { DataTypes } from 'sequelize';

export function defineBusModel(sequelize) {
  return sequelize.define(
    'Bus',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      operatorId: { type: DataTypes.UUID, allowNull: false },
      plateNumber: { type: DataTypes.STRING(40), allowNull: false, unique: true },
      model: { type: DataTypes.STRING(120), allowNull: false },
      seatLayoutType: { type: DataTypes.STRING(40), allowNull: false, defaultValue: 'STANDARD_2X2' },
      totalSeats: { type: DataTypes.INTEGER, allowNull: false },
      amenities: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
      imageS3Key: { type: DataTypes.STRING(255), allowNull: true },
      status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'ACTIVE' }
    },
    {
      tableName: 'buses',
      timestamps: true,
      underscored: true
    }
  );
}

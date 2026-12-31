import { DataTypes } from 'sequelize';

export function defineBusSeatModel(sequelize) {
  return sequelize.define(
    'BusSeat',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      busId: { type: DataTypes.UUID, allowNull: false },
      seatNumber: { type: DataTypes.STRING(16), allowNull: false },
      rowIndex: { type: DataTypes.INTEGER, allowNull: false },
      columnIndex: { type: DataTypes.INTEGER, allowNull: false },
      seatType: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'REGULAR' },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
    },
    {
      tableName: 'bus_seats',
      timestamps: true,
      underscored: true
    }
  );
}

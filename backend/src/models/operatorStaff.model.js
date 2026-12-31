import { DataTypes } from 'sequelize';

export function defineOperatorStaffModel(sequelize) {
  return sequelize.define(
    'OperatorStaff',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      operatorId: { type: DataTypes.UUID, allowNull: false },
      userId: { type: DataTypes.UUID, allowNull: false },
      staffRole: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'DISPATCHER' },
      isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true }
    },
    {
      tableName: 'operator_staff',
      timestamps: true,
      underscored: true
    }
  );
}

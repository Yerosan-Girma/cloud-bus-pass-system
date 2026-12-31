import { DataTypes } from 'sequelize';

export function defineTicketValidationModel(sequelize) {
  return sequelize.define(
    'TicketValidation',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      ticketId: { type: DataTypes.UUID, allowNull: true },
      tripId: { type: DataTypes.UUID, allowNull: true },
      inspectorId: { type: DataTypes.UUID, allowNull: false },
      tokenIdPresented: { type: DataTypes.STRING(128), allowNull: true },
      validationResult: { type: DataTypes.STRING(40), allowNull: false },
      failureReason: { type: DataTypes.STRING(255), allowNull: true },
      deviceInfo: { type: DataTypes.STRING(255), allowNull: true },
      validatedAt: { type: DataTypes.DATE, allowNull: false }
    },
    {
      tableName: 'ticket_validations',
      timestamps: true,
      underscored: true
    }
  );
}

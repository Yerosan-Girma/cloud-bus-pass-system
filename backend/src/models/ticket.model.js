import { DataTypes } from 'sequelize';

export function defineTicketModel(sequelize) {
  const Ticket = sequelize.define(
    'Ticket',
    {
      id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
      ticketReference: { type: DataTypes.STRING(64), allowNull: false, unique: true },
      bookingId: { type: DataTypes.UUID, allowNull: false },
      tripId: { type: DataTypes.UUID, allowNull: false },
      userId: { type: DataTypes.UUID, allowNull: false },
      seatNumber: { type: DataTypes.STRING(16), allowNull: false },
      passengerName: { type: DataTypes.STRING(150), allowNull: false },
      tokenId: { type: DataTypes.STRING(128), allowNull: false, unique: true },
      qrTokenHash: { type: DataTypes.STRING(128), allowNull: false },
      pdfS3Key: { type: DataTypes.STRING(255), allowNull: true },
      status: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'PENDING_GENERATION' },
      issuedAt: { type: DataTypes.DATE, allowNull: false },
      usedAt: { type: DataTypes.DATE, allowNull: true },
      expiresAt: { type: DataTypes.DATE, allowNull: false },
      revokedAt: { type: DataTypes.DATE, allowNull: true },
      reissueCount: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 }
    },
    {
      tableName: 'tickets',
      timestamps: true,
      underscored: true
    }
  );

  // Never serialize server-side verification secrets outside signed QR payloads
  Ticket.prototype.toJSON = function toJSON() {
    const values = { ...this.get() };
    delete values.qrTokenHash;
    delete values.tokenId;
    return values;
  };

  return Ticket;
}

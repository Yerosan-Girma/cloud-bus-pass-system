module.exports = {
  async up(q, S) {
    await q.sequelize.transaction(async transaction => {
      await q.addColumn('booking_seats', 'traveler_name', { type: S.STRING(150) }, { transaction });
      await q.addColumn('booking_seats', 'traveler_phone', { type: S.STRING(32) }, { transaction });
      await q.createTable('support_tickets', {
        id: { type: S.UUID, primaryKey: true },
        user_id: { type: S.UUID, references: { model: 'users', key: 'id' }, onDelete: 'SET NULL' },
        name: { type: S.STRING, allowNull: false },
        email: { type: S.STRING, allowNull: false },
        subject: { type: S.STRING, allowNull: false },
        category: { type: S.STRING, allowNull: false },
        message: { type: S.TEXT, allowNull: false },
        status: { type: S.STRING, allowNull: false },
        replies: { type: S.JSONB, allowNull: false },
        created_at: { type: S.DATE, allowNull: false },
        updated_at: { type: S.DATE, allowNull: false }
      }, { transaction });
      await q.addIndex('support_tickets', ['user_id','updated_at'], { transaction });
    });
  },
  async down(q) {
    await q.dropTable('support_tickets');
    await q.removeColumn('booking_seats', 'traveler_name');
    await q.removeColumn('booking_seats', 'traveler_phone');
  }
};

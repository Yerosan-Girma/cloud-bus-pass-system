module.exports = {
  async up(q, S) {
    await q.sequelize.transaction(async transaction => {
      await q.addColumn('users', 'verification_hash', { type: S.STRING(64) }, { transaction });
      await q.addColumn('users', 'verification_expires_at', { type: S.DATE }, { transaction });
    });
  },
  async down(q) {
    await q.removeColumn('users', 'verification_hash');
    await q.removeColumn('users', 'verification_expires_at');
  }
};

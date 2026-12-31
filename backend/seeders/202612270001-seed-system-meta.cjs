'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.bulkInsert(
      'system_meta',
      [
        {
          key: 'schema_phase',
          value: 'phase-1-foundation',
          created_at: new Date(),
          updated_at: new Date()
        }
      ],
      { ignoreDuplicates: true }
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('system_meta', { key: 'schema_phase' });
  }
};

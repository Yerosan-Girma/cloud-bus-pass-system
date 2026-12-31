'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('bus_pass_plans', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      operator_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'bus_operators', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      route_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'routes', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      name: {
        type: Sequelize.STRING(150),
        allowNull: false
      },
      code: {
        type: Sequelize.STRING(50),
        allowNull: false,
        unique: true
      },
      plan_type: {
        type: Sequelize.STRING(30),
        allowNull: false
      },
      price_minor: {
        type: Sequelize.BIGINT,
        allowNull: false
      },
      currency: {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: 'ETB'
      },
      validity_days: {
        type: Sequelize.INTEGER,
        allowNull: false
      },
      max_rides: {
        type: Sequelize.INTEGER,
        allowNull: true
      },
      activation_mode: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'ON_PURCHASE'
      },
      is_active: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    await queryInterface.sequelize.query(
      'ALTER TABLE bus_pass_plans ADD CONSTRAINT bus_pass_plans_valid CHECK (price_minor >= 0 AND validity_days > 0);'
    );

    await queryInterface.createTable('bus_passes', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      pass_reference: {
        type: Sequelize.STRING(64),
        allowNull: false,
        unique: true
      },
      plan_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'bus_pass_plans', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      operator_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'bus_operators', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      route_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'routes', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      token_id: {
        type: Sequelize.STRING(128),
        allowNull: false,
        unique: true
      },
      qr_token_hash: {
        type: Sequelize.STRING(128),
        allowNull: false
      },
      document_s3_key: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      remaining_rides: {
        type: Sequelize.INTEGER,
        allowNull: true
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'INACTIVE'
      },
      activated_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      expires_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      last_used_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    await queryInterface.addIndex('bus_passes', ['user_id', 'status'], {
      name: 'bus_passes_user_status_idx'
    });

    await queryInterface.createTable('pass_usage', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      bus_pass_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'bus_passes', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      trip_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'trips', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      inspector_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      idempotency_key: {
        type: Sequelize.STRING(128),
        allowNull: true,
        unique: true
      },
      rides_deducted: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 1
      },
      used_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    await queryInterface.createTable('bookings', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      booking_reference: {
        type: Sequelize.STRING(64),
        allowNull: false,
        unique: true
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      trip_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'trips', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      fare_version_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'fare_versions', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      passenger_name: {
        type: Sequelize.STRING(150),
        allowNull: false
      },
      passenger_phone: {
        type: Sequelize.STRING(32),
        allowNull: false
      },
      passenger_email: {
        type: Sequelize.STRING(255),
        allowNull: false
      },
      seat_count: {
        type: Sequelize.INTEGER,
        allowNull: false
      },
      base_amount_minor: {
        type: Sequelize.BIGINT,
        allowNull: false
      },
      discount_amount_minor: {
        type: Sequelize.BIGINT,
        allowNull: false,
        defaultValue: 0
      },
      service_fee_amount_minor: {
        type: Sequelize.BIGINT,
        allowNull: false,
        defaultValue: 0
      },
      total_amount_minor: {
        type: Sequelize.BIGINT,
        allowNull: false
      },
      currency: {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: 'ETB'
      },
      fare_snapshot: {
        type: Sequelize.JSONB,
        allowNull: false
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING_PAYMENT'
      },
      expires_at: {
        type: Sequelize.DATE,
        allowNull: false
      },
      confirmed_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      cancelled_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      idempotency_key: {
        type: Sequelize.STRING(128),
        allowNull: true,
        unique: true
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    await queryInterface.sequelize.query(
      'ALTER TABLE bookings ADD CONSTRAINT bookings_valid_amounts CHECK (seat_count > 0 AND base_amount_minor >= 0 AND total_amount_minor >= 0);'
    );
    await queryInterface.addIndex('bookings', ['user_id', 'created_at'], {
      name: 'bookings_user_created_idx'
    });
    await queryInterface.addIndex('bookings', ['status', 'expires_at'], {
      name: 'bookings_status_expires_idx'
    });

    await queryInterface.createTable('booking_seats', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      booking_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'bookings', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      trip_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'trips', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      trip_seat_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'trip_seats', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      seat_number: {
        type: Sequelize.STRING(16),
        allowNull: false
      },
      unit_fare_minor: {
        type: Sequelize.BIGINT,
        allowNull: false
      },
      is_active_lock: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    await queryInterface.sequelize.query(
      'CREATE UNIQUE INDEX booking_seats_active_trip_seat_uq ON booking_seats (trip_seat_id) WHERE is_active_lock = true;'
    );
    await queryInterface.addIndex('booking_seats', ['booking_id'], {
      name: 'booking_seats_booking_id_idx'
    });

    await queryInterface.createTable('payments', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      payment_reference: {
        type: Sequelize.STRING(64),
        allowNull: false,
        unique: true
      },
      booking_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'bookings', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      bus_pass_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'bus_passes', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      provider: {
        type: Sequelize.STRING(40),
        allowNull: false,
        defaultValue: 'mock'
      },
      provider_transaction_ref: {
        type: Sequelize.STRING(128),
        allowNull: true,
        unique: true
      },
      amount_minor: {
        type: Sequelize.BIGINT,
        allowNull: false
      },
      currency: {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: 'ETB'
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'INITIATED'
      },
      idempotency_key: {
        type: Sequelize.STRING(128),
        allowNull: false,
        unique: true
      },
      receipt_s3_key: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      metadata: {
        type: Sequelize.JSONB,
        allowNull: false,
        defaultValue: {}
      },
      paid_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    await queryInterface.sequelize.query(
      'ALTER TABLE payments ADD CONSTRAINT payments_amount_non_neg CHECK (amount_minor >= 0);'
    );
    await queryInterface.addIndex('payments', ['booking_id'], { name: 'payments_booking_id_idx' });

    await queryInterface.createTable('tickets', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      ticket_reference: {
        type: Sequelize.STRING(64),
        allowNull: false,
        unique: true
      },
      booking_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'bookings', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      trip_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'trips', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      seat_number: {
        type: Sequelize.STRING(16),
        allowNull: false
      },
      passenger_name: {
        type: Sequelize.STRING(150),
        allowNull: false
      },
      token_id: {
        type: Sequelize.STRING(128),
        allowNull: false,
        unique: true
      },
      qr_token_hash: {
        type: Sequelize.STRING(128),
        allowNull: false
      },
      pdf_s3_key: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'PENDING_GENERATION'
      },
      issued_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      used_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      expires_at: {
        type: Sequelize.DATE,
        allowNull: false
      },
      revoked_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      reissue_count: {
        type: Sequelize.INTEGER,
        allowNull: false,
        defaultValue: 0
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    await queryInterface.addIndex('tickets', ['user_id', 'status'], {
      name: 'tickets_user_status_idx'
    });
    await queryInterface.addIndex('tickets', ['booking_id'], {
      name: 'tickets_booking_id_idx'
    });

    await queryInterface.createTable('ticket_validations', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      ticket_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'tickets', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      trip_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'trips', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      inspector_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      token_id_presented: {
        type: Sequelize.STRING(128),
        allowNull: true
      },
      validation_result: {
        type: Sequelize.STRING(40),
        allowNull: false
      },
      failure_reason: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      device_info: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      validated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    await queryInterface.addIndex('ticket_validations', ['ticket_id', 'validated_at'], {
      name: 'ticket_validations_ticket_time_idx'
    });

    await queryInterface.createTable('refunds', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      refund_reference: {
        type: Sequelize.STRING(64),
        allowNull: false,
        unique: true
      },
      booking_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'bookings', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      payment_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'payments', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      requested_by: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      reviewed_by: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      amount_minor: {
        type: Sequelize.BIGINT,
        allowNull: false
      },
      currency: {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: 'ETB'
      },
      reason: {
        type: Sequelize.STRING(500),
        allowNull: false
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'REQUESTED'
      },
      provider_refund_ref: {
        type: Sequelize.STRING(128),
        allowNull: true
      },
      processed_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    await queryInterface.sequelize.query(
      'ALTER TABLE refunds ADD CONSTRAINT refunds_amount_non_neg CHECK (amount_minor >= 0);'
    );
  },

  async down(queryInterface) {
    await queryInterface.dropTable('refunds');
    await queryInterface.dropTable('ticket_validations');
    await queryInterface.dropTable('tickets');
    await queryInterface.dropTable('payments');
    await queryInterface.dropTable('booking_seats');
    await queryInterface.dropTable('bookings');
    await queryInterface.dropTable('pass_usage');
    await queryInterface.dropTable('bus_passes');
    await queryInterface.dropTable('bus_pass_plans');
  }
};

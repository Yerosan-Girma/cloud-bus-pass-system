'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('buses', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      operator_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'bus_operators', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      plate_number: {
        type: Sequelize.STRING(40),
        allowNull: false,
        unique: true
      },
      model: {
        type: Sequelize.STRING(120),
        allowNull: false
      },
      seat_layout_type: {
        type: Sequelize.STRING(40),
        allowNull: false,
        defaultValue: 'STANDARD_2X2'
      },
      total_seats: {
        type: Sequelize.INTEGER,
        allowNull: false
      },
      amenities: {
        type: Sequelize.JSONB,
        allowNull: false,
        defaultValue: {}
      },
      image_s3_key: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'ACTIVE'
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
      'ALTER TABLE buses ADD CONSTRAINT buses_total_seats_positive CHECK (total_seats > 0);'
    );
    await queryInterface.addIndex('buses', ['operator_id'], { name: 'buses_operator_id_idx' });

    await queryInterface.createTable('bus_seats', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      bus_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'buses', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      seat_number: {
        type: Sequelize.STRING(16),
        allowNull: false
      },
      row_index: {
        type: Sequelize.INTEGER,
        allowNull: false
      },
      column_index: {
        type: Sequelize.INTEGER,
        allowNull: false
      },
      seat_type: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'REGULAR'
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

    await queryInterface.addConstraint('bus_seats', {
      fields: ['bus_id', 'seat_number'],
      type: 'unique',
      name: 'bus_seats_bus_seat_number_uq'
    });

    await queryInterface.createTable('stations', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      name: {
        type: Sequelize.STRING(150),
        allowNull: false
      },
      city: {
        type: Sequelize.STRING(100),
        allowNull: false
      },
      code: {
        type: Sequelize.STRING(32),
        allowNull: false,
        unique: true
      },
      address: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      latitude: {
        type: Sequelize.DECIMAL(9, 6),
        allowNull: true
      },
      longitude: {
        type: Sequelize.DECIMAL(9, 6),
        allowNull: true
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

    await queryInterface.addIndex('stations', ['city'], { name: 'stations_city_idx' });

    await queryInterface.createTable('routes', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      operator_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'bus_operators', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      origin_station_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'stations', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      destination_station_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'stations', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      route_code: {
        type: Sequelize.STRING(40),
        allowNull: false
      },
      name: {
        type: Sequelize.STRING(180),
        allowNull: false
      },
      distance_km: {
        type: Sequelize.DECIMAL(8, 2),
        allowNull: false
      },
      estimated_duration_minutes: {
        type: Sequelize.INTEGER,
        allowNull: false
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

    await queryInterface.addConstraint('routes', {
      fields: ['operator_id', 'route_code'],
      type: 'unique',
      name: 'routes_operator_route_code_uq'
    });
    await queryInterface.sequelize.query(
      'ALTER TABLE routes ADD CONSTRAINT routes_origin_dest_diff CHECK (origin_station_id <> destination_station_id);'
    );

    await queryInterface.createTable('trips', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      operator_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'bus_operators', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      route_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'routes', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      bus_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'buses', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      inspector_user_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      departure_time: {
        type: Sequelize.DATE,
        allowNull: false
      },
      arrival_time: {
        type: Sequelize.DATE,
        allowNull: false
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'SCHEDULED'
      },
      available_seats: {
        type: Sequelize.INTEGER,
        allowNull: false
      },
      cancellation_reason: {
        type: Sequelize.STRING(255),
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
      'ALTER TABLE trips ADD CONSTRAINT trips_time_valid CHECK (arrival_time > departure_time);'
    );
    await queryInterface.sequelize.query(
      'ALTER TABLE trips ADD CONSTRAINT trips_available_seats_non_neg CHECK (available_seats >= 0);'
    );
    await queryInterface.addIndex('trips', ['route_id', 'departure_time'], {
      name: 'trips_route_departure_idx'
    });
    await queryInterface.addIndex('trips', ['bus_id', 'departure_time'], {
      name: 'trips_bus_departure_idx'
    });
    await queryInterface.addIndex('trips', ['operator_id', 'status'], {
      name: 'trips_operator_status_idx'
    });

    await queryInterface.createTable('trip_seats', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      trip_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'trips', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      bus_seat_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'bus_seats', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
      },
      seat_number: {
        type: Sequelize.STRING(16),
        allowNull: false
      },
      seat_type: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'REGULAR'
      },
      status: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'AVAILABLE'
      },
      reserved_by_booking_id: {
        type: Sequelize.UUID,
        allowNull: true
      },
      reserved_until: {
        type: Sequelize.DATE,
        allowNull: true
      },
      version: {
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

    await queryInterface.addConstraint('trip_seats', {
      fields: ['trip_id', 'seat_number'],
      type: 'unique',
      name: 'trip_seats_trip_seat_number_uq'
    });
    await queryInterface.addIndex('trip_seats', ['trip_id', 'status', 'reserved_until'], {
      name: 'trip_seats_status_expiry_idx'
    });

    await queryInterface.createTable('fare_rules', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      operator_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'bus_operators', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      route_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'routes', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      seat_type: {
        type: Sequelize.STRING(30),
        allowNull: false,
        defaultValue: 'REGULAR'
      },
      currency: {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: 'ETB'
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

    await queryInterface.addConstraint('fare_rules', {
      fields: ['route_id', 'seat_type'],
      type: 'unique',
      name: 'fare_rules_route_seat_type_uq'
    });

    await queryInterface.createTable('fare_versions', {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false
      },
      fare_rule_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'fare_rules', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      version_number: {
        type: Sequelize.INTEGER,
        allowNull: false
      },
      base_fare_minor: {
        type: Sequelize.BIGINT,
        allowNull: false
      },
      discount_minor: {
        type: Sequelize.BIGINT,
        allowNull: false,
        defaultValue: 0
      },
      service_fee_minor: {
        type: Sequelize.BIGINT,
        allowNull: false,
        defaultValue: 0
      },
      final_fare_minor: {
        type: Sequelize.BIGINT,
        allowNull: false
      },
      currency: {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: 'ETB'
      },
      effective_from: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      effective_to: {
        type: Sequelize.DATE,
        allowNull: true
      },
      created_by: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: 'users', key: 'id' },
        onUpdate: 'CASCADE',
        onDelete: 'RESTRICT'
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

    await queryInterface.addConstraint('fare_versions', {
      fields: ['fare_rule_id', 'version_number'],
      type: 'unique',
      name: 'fare_versions_rule_version_uq'
    });
    await queryInterface.sequelize.query(
      'ALTER TABLE fare_versions ADD CONSTRAINT fare_versions_amounts_non_neg CHECK (base_fare_minor >= 0 AND discount_minor >= 0 AND service_fee_minor >= 0 AND final_fare_minor >= 0);'
    );
  },

  async down(queryInterface) {
    await queryInterface.dropTable('fare_versions');
    await queryInterface.dropTable('fare_rules');
    await queryInterface.dropTable('trip_seats');
    await queryInterface.dropTable('trips');
    await queryInterface.dropTable('routes');
    await queryInterface.dropTable('stations');
    await queryInterface.dropTable('bus_seats');
    await queryInterface.dropTable('buses');
  }
};

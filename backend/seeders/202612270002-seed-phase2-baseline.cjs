'use strict';

const bcrypt = require('bcrypt');

const IDS = {
  admin: '10000000-0000-4000-8000-000000000001',
  operatorUser: '10000000-0000-4000-8000-000000000002',
  inspectorUser: '10000000-0000-4000-8000-000000000003',
  passengerUser: '10000000-0000-4000-8000-000000000004',
  operator: '20000000-0000-4000-8000-000000000001',
  staff: '20000000-0000-4000-8000-000000000002',
  bus: '30000000-0000-4000-8000-000000000001',
  stationAddis: '40000000-0000-4000-8000-000000000001',
  stationAdama: '40000000-0000-4000-8000-000000000002',
  stationHawassa: '40000000-0000-4000-8000-000000000003',
  routeAddisAdama: '50000000-0000-4000-8000-000000000001',
  routeAddisHawassa: '50000000-0000-4000-8000-000000000002',
  fareRuleAdama: '60000000-0000-4000-8000-000000000001',
  fareVersionAdama: '61000000-0000-4000-8000-000000000001',
  planDaily: '70000000-0000-4000-8000-000000000001',
  planMonthlyRoute: '70000000-0000-4000-8000-000000000002'
};

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    const devPasswordHash = await bcrypt.hash('LocalPass123!', 10);

    await queryInterface.bulkInsert(
      'users',
      [
        {
          id: IDS.admin,
          email: 'admin@cloudbus.local',
          phone: '+251911000001',
          password_hash: devPasswordHash,
          full_name: 'System Administrator',
          role: 'ADMIN',
          status: 'ACTIVE',
          email_verified_at: now,
          created_at: now,
          updated_at: now
        },
        {
          id: IDS.operatorUser,
          email: 'operator@cloudbus.local',
          phone: '+251911000002',
          password_hash: devPasswordHash,
          full_name: 'Selam Express Manager',
          role: 'OPERATOR',
          status: 'ACTIVE',
          email_verified_at: now,
          created_at: now,
          updated_at: now
        },
        {
          id: IDS.inspectorUser,
          email: 'inspector@cloudbus.local',
          phone: '+251911000003',
          password_hash: devPasswordHash,
          full_name: 'Route Ticket Inspector',
          role: 'INSPECTOR',
          status: 'ACTIVE',
          email_verified_at: now,
          created_at: now,
          updated_at: now
        },
        {
          id: IDS.passengerUser,
          email: 'passenger@cloudbus.local',
          phone: '+251911000004',
          password_hash: devPasswordHash,
          full_name: 'Abebe Bikila',
          role: 'PASSENGER',
          status: 'ACTIVE',
          email_verified_at: now,
          created_at: now,
          updated_at: now
        }
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.bulkInsert(
      'bus_operators',
      [
        {
          id: IDS.operator,
          owner_user_id: IDS.operatorUser,
          name: 'Selam Express Transit',
          code: 'SELAM-EXP',
          contact_email: 'dispatch@cloudbus.local',
          contact_phone: '+251911000002',
          license_number: 'ET-TRN-2026-001',
          status: 'ACTIVE',
          created_at: now,
          updated_at: now
        }
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.bulkInsert(
      'operator_staff',
      [
        {
          id: IDS.staff,
          operator_id: IDS.operator,
          user_id: IDS.inspectorUser,
          staff_role: 'INSPECTOR',
          is_active: true,
          created_at: now,
          updated_at: now
        }
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.bulkInsert(
      'buses',
      [
        {
          id: IDS.bus,
          operator_id: IDS.operator,
          plate_number: 'ET-AA-4401',
          model: 'Yutong ZK6122H9',
          seat_layout_type: 'STANDARD_2X2',
          total_seats: 16,
          amenities: JSON.stringify({ wifi: true, ac: true, usbCharging: true }),
          status: 'ACTIVE',
          created_at: now,
          updated_at: now
        }
      ],
      { ignoreDuplicates: true }
    );

    const seats = [];
    const cols = ['A', 'B', 'C', 'D'];
    for (let row = 1; row <= 4; row += 1) {
      for (let colIdx = 0; colIdx < cols.length; colIdx += 1) {
        const idx = (row - 1) * 4 + colIdx + 1;
        seats.push({
          id: `31000000-0000-4000-8000-${String(idx).padStart(12, '0')}`,
          bus_id: IDS.bus,
          seat_number: `${row}${cols[colIdx]}`,
          row_index: row,
          column_index: colIdx + 1,
          seat_type: 'REGULAR',
          is_active: true,
          created_at: now,
          updated_at: now
        });
      }
    }
    await queryInterface.bulkInsert('bus_seats', seats, { ignoreDuplicates: true });

    await queryInterface.bulkInsert(
      'stations',
      [
        {
          id: IDS.stationAddis,
          name: 'Meskel Square Central Terminal',
          city: 'Addis Ababa',
          code: 'ADD-MSQ',
          address: 'Meskel Square, Addis Ababa',
          is_active: true,
          created_at: now,
          updated_at: now
        },
        {
          id: IDS.stationAdama,
          name: 'Adama Bus Terminal',
          city: 'Adama',
          code: 'ADA-MAIN',
          address: 'Adama Central Ring Road',
          is_active: true,
          created_at: now,
          updated_at: now
        },
        {
          id: IDS.stationHawassa,
          name: 'Hawassa Main Bus Station',
          city: 'Hawassa',
          code: 'HAW-MAIN',
          address: 'Hawassa Piazza Boulevard',
          is_active: true,
          created_at: now,
          updated_at: now
        }
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.bulkInsert(
      'routes',
      [
        {
          id: IDS.routeAddisAdama,
          operator_id: IDS.operator,
          origin_station_id: IDS.stationAddis,
          destination_station_id: IDS.stationAdama,
          route_code: 'ADD-ADA-01',
          name: 'Addis Ababa to Adama Express',
          distance_km: 99.5,
          estimated_duration_minutes: 95,
          is_active: true,
          created_at: now,
          updated_at: now
        },
        {
          id: IDS.routeAddisHawassa,
          operator_id: IDS.operator,
          origin_station_id: IDS.stationAddis,
          destination_station_id: IDS.stationHawassa,
          route_code: 'ADD-HAW-01',
          name: 'Addis Ababa to Hawassa Corridor',
          distance_km: 275.0,
          estimated_duration_minutes: 260,
          is_active: true,
          created_at: now,
          updated_at: now
        }
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.bulkInsert(
      'fare_rules',
      [
        {
          id: IDS.fareRuleAdama,
          operator_id: IDS.operator,
          route_id: IDS.routeAddisAdama,
          seat_type: 'REGULAR',
          currency: 'ETB',
          is_active: true,
          created_at: now,
          updated_at: now
        }
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.bulkInsert(
      'fare_versions',
      [
        {
          id: IDS.fareVersionAdama,
          fare_rule_id: IDS.fareRuleAdama,
          version_number: 1,
          base_fare_minor: 25000,
          discount_minor: 0,
          service_fee_minor: 1500,
          final_fare_minor: 26500,
          currency: 'ETB',
          effective_from: now,
          created_by: IDS.operatorUser,
          created_at: now,
          updated_at: now
        }
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.bulkInsert(
      'bus_pass_plans',
      [
        {
          id: IDS.planDaily,
          operator_id: IDS.operator,
          route_id: null,
          name: 'Daily Unlimited Commuter Pass',
          code: 'PASS-DAILY-ALL',
          plan_type: 'DAILY',
          price_minor: 15000,
          currency: 'ETB',
          validity_days: 1,
          max_rides: null,
          activation_mode: 'ON_FIRST_USE',
          is_active: true,
          created_at: now,
          updated_at: now
        },
        {
          id: IDS.planMonthlyRoute,
          operator_id: IDS.operator,
          route_id: IDS.routeAddisAdama,
          name: 'Addis-Adama Monthly 40-Ride Pass',
          code: 'PASS-MON-ADD-ADA-40',
          plan_type: 'MULTI_RIDE',
          price_minor: 650000,
          currency: 'ETB',
          validity_days: 30,
          max_rides: 40,
          activation_mode: 'ON_PURCHASE',
          is_active: true,
          created_at: now,
          updated_at: now
        }
      ],
      { ignoreDuplicates: true }
    );

    await queryInterface.sequelize.query(
      "INSERT INTO system_meta (key, value, created_at, updated_at) VALUES ('schema_phase', 'phase-2a-auth-and-schema', NOW(), NOW()) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW();"
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('bus_pass_plans', {
      id: [IDS.planDaily, IDS.planMonthlyRoute]
    });
    await queryInterface.bulkDelete('fare_versions', { id: IDS.fareVersionAdama });
    await queryInterface.bulkDelete('fare_rules', { id: IDS.fareRuleAdama });
    await queryInterface.bulkDelete('routes', {
      id: [IDS.routeAddisAdama, IDS.routeAddisHawassa]
    });
    await queryInterface.bulkDelete('stations', {
      id: [IDS.stationAddis, IDS.stationAdama, IDS.stationHawassa]
    });
    await queryInterface.bulkDelete('bus_seats', { bus_id: IDS.bus });
    await queryInterface.bulkDelete('buses', { id: IDS.bus });
    await queryInterface.bulkDelete('operator_staff', { id: IDS.staff });
    await queryInterface.bulkDelete('bus_operators', { id: IDS.operator });
    await queryInterface.bulkDelete('users', {
      id: [IDS.admin, IDS.operatorUser, IDS.inspectorUser, IDS.passengerUser]
    });
  }
};

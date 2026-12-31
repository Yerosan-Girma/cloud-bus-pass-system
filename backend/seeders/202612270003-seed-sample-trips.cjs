'use strict';

const IDS = {
  operatorUser: '10000000-0000-4000-8000-000000000002',
  inspectorUser: '10000000-0000-4000-8000-000000000003',
  operator: '20000000-0000-4000-8000-000000000001',
  bus1: '30000000-0000-4000-8000-000000000001',
  bus2: '30000000-0000-4000-8000-000000000002',
  routeAddisAdama: '50000000-0000-4000-8000-000000000001',
  routeAddisHawassa: '50000000-0000-4000-8000-000000000002',
  fareRuleHawassa: '60000000-0000-4000-8000-000000000002',
  fareVersionHawassa: '61000000-0000-4000-8000-000000000002',
  fareRuleHawassaVip: '60000000-0000-4000-8000-000000000003',
  fareVersionHawassaVip: '61000000-0000-4000-8000-000000000003',
  planWeekly: '70000000-0000-4000-8000-000000000003',
  planMonthly: '70000000-0000-4000-8000-000000000004',
  planRouteSpecific: '70000000-0000-4000-8000-000000000005',
  trip1: '80000000-0000-4000-8000-000000000001',
  trip2: '80000000-0000-4000-8000-000000000002',
  trip3: '80000000-0000-4000-8000-000000000003'
};

module.exports = {
  async up(queryInterface) {
    const now = new Date();

    await queryInterface.bulkInsert(
      'buses',
      [
        {
          id: IDS.bus2,
          operator_id: IDS.operator,
          plate_number: 'ET-AA-7702',
          model: 'Mercedes-Benz Tourismo VIP',
          seat_layout_type: 'VIP_2X1',
          total_seats: 12,
          amenities: JSON.stringify({ wifi: true, ac: true, usbCharging: true, recliner: true }),
          status: 'ACTIVE',
          created_at: now,
          updated_at: now
        }
      ],
      { ignoreDuplicates: true }
    );

    const bus2Seats = [];
    const colsVip = ['A', 'B', 'C'];
    for (let row = 1; row <= 4; row += 1) {
      for (let colIdx = 0; colIdx < colsVip.length; colIdx += 1) {
        const idx = (row - 1) * 3 + colIdx + 1;
        bus2Seats.push({
          id: `32000000-0000-4000-8000-${String(idx).padStart(12, '0')}`,
          bus_id: IDS.bus2,
          seat_number: `${row}${colsVip[colIdx]}`,
          row_index: row,
          column_index: colIdx + 1,
          seat_type: 'VIP',
          is_active: true,
          created_at: now,
          updated_at: now
        });
      }
    }
    await queryInterface.bulkInsert('bus_seats', bus2Seats, { ignoreDuplicates: true });

    await queryInterface.bulkInsert(
      'fare_rules',
      [
        {
          id: IDS.fareRuleHawassa,
          operator_id: IDS.operator,
          route_id: IDS.routeAddisHawassa,
          seat_type: 'REGULAR',
          currency: 'ETB',
          is_active: true,
          created_at: now,
          updated_at: now
        },
        {
          id: IDS.fareRuleHawassaVip,
          operator_id: IDS.operator,
          route_id: IDS.routeAddisHawassa,
          seat_type: 'VIP',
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
          id: IDS.fareVersionHawassa,
          fare_rule_id: IDS.fareRuleHawassa,
          version_number: 1,
          base_fare_minor: 52000,
          discount_minor: 0,
          service_fee_minor: 2500,
          final_fare_minor: 54500,
          currency: 'ETB',
          effective_from: now,
          created_by: IDS.operatorUser,
          created_at: now,
          updated_at: now
        },
        {
          id: IDS.fareVersionHawassaVip,
          fare_rule_id: IDS.fareRuleHawassaVip,
          version_number: 1,
          base_fare_minor: 72000,
          discount_minor: 2000,
          service_fee_minor: 3000,
          final_fare_minor: 73000,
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
          id: IDS.planWeekly,
          operator_id: IDS.operator,
          route_id: null,
          name: 'Weekly City & Express Pass',
          code: 'PASS-WEEKLY-ALL',
          plan_type: 'WEEKLY',
          price_minor: 85000,
          currency: 'ETB',
          validity_days: 7,
          max_rides: 20,
          activation_mode: 'ON_PURCHASE',
          is_active: true,
          created_at: now,
          updated_at: now
        },
        {
          id: IDS.planMonthly,
          operator_id: IDS.operator,
          route_id: null,
          name: 'Monthly All-Corridor Pass',
          code: 'PASS-MONTHLY-ALL',
          plan_type: 'MONTHLY',
          price_minor: 290000,
          currency: 'ETB',
          validity_days: 30,
          max_rides: null,
          activation_mode: 'ON_PURCHASE',
          is_active: true,
          created_at: now,
          updated_at: now
        },
        {
          id: IDS.planRouteSpecific,
          operator_id: IDS.operator,
          route_id: IDS.routeAddisAdama,
          name: 'Adama Express Route Pass (14 Days)',
          code: 'PASS-ROUTE-ADAMA-14',
          plan_type: 'ROUTE_SPECIFIC',
          price_minor: 195000,
          currency: 'ETB',
          validity_days: 14,
          max_rides: 16,
          activation_mode: 'ON_FIRST_USE',
          is_active: true,
          created_at: now,
          updated_at: now
        }
      ],
      { ignoreDuplicates: true }
    );

    const plusHours = (hours) => new Date(now.getTime() + hours * 3600 * 1000);

    await queryInterface.bulkInsert(
      'trips',
      [
        {
          id: IDS.trip1,
          operator_id: IDS.operator,
          route_id: IDS.routeAddisAdama,
          bus_id: IDS.bus1,
          inspector_user_id: IDS.inspectorUser,
          departure_time: plusHours(36),
          arrival_time: plusHours(37.5),
          status: 'SCHEDULED',
          available_seats: 16,
          created_at: now,
          updated_at: now
        },
        {
          id: IDS.trip2,
          operator_id: IDS.operator,
          route_id: IDS.routeAddisHawassa,
          bus_id: IDS.bus2,
          inspector_user_id: IDS.inspectorUser,
          departure_time: plusHours(40),
          arrival_time: plusHours(44.5),
          status: 'SCHEDULED',
          available_seats: 12,
          created_at: now,
          updated_at: now
        },
        {
          id: IDS.trip3,
          operator_id: IDS.operator,
          route_id: IDS.routeAddisAdama,
          bus_id: IDS.bus1,
          inspector_user_id: IDS.inspectorUser,
          departure_time: plusHours(60),
          arrival_time: plusHours(61.5),
          status: 'SCHEDULED',
          available_seats: 16,
          created_at: now,
          updated_at: now
        }
      ],
      { ignoreDuplicates: true }
    );

    const tripSeats = [];
    const colsStd = ['A', 'B', 'C', 'D'];
    for (const [tripIdx, tripId] of [
      [1, IDS.trip1],
      [3, IDS.trip3]
    ]) {
      for (let row = 1; row <= 4; row += 1) {
        for (let colIdx = 0; colIdx < colsStd.length; colIdx += 1) {
          const idx = (row - 1) * 4 + colIdx + 1;
          tripSeats.push({
            id: `8${tripIdx}000000-0000-4000-8000-${String(idx).padStart(12, '0')}`,
            trip_id: tripId,
            bus_seat_id: `31000000-0000-4000-8000-${String(idx).padStart(12, '0')}`,
            seat_number: `${row}${colsStd[colIdx]}`,
            seat_type: 'REGULAR',
            status: 'AVAILABLE',
            version: 0,
            created_at: now,
            updated_at: now
          });
        }
      }
    }

    for (let row = 1; row <= 4; row += 1) {
      for (let colIdx = 0; colIdx < colsVip.length; colIdx += 1) {
        const idx = (row - 1) * 3 + colIdx + 1;
        tripSeats.push({
          id: `82000000-0000-4000-8000-${String(idx).padStart(12, '0')}`,
          trip_id: IDS.trip2,
          bus_seat_id: `32000000-0000-4000-8000-${String(idx).padStart(12, '0')}`,
          seat_number: `${row}${colsVip[colIdx]}`,
          seat_type: 'VIP',
          status: 'AVAILABLE',
          version: 0,
          created_at: now,
          updated_at: now
        });
      }
    }

    await queryInterface.bulkInsert('trip_seats', tripSeats, { ignoreDuplicates: true });
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('trip_seats', { trip_id: [IDS.trip1, IDS.trip2, IDS.trip3] });
    await queryInterface.bulkDelete('trips', { id: [IDS.trip1, IDS.trip2, IDS.trip3] });
    await queryInterface.bulkDelete('bus_pass_plans', {
      id: [IDS.planWeekly, IDS.planMonthly, IDS.planRouteSpecific]
    });
    await queryInterface.bulkDelete('fare_versions', {
      id: [IDS.fareVersionHawassa, IDS.fareVersionHawassaVip]
    });
    await queryInterface.bulkDelete('fare_rules', {
      id: [IDS.fareRuleHawassa, IDS.fareRuleHawassaVip]
    });
    await queryInterface.bulkDelete('bus_seats', { bus_id: IDS.bus2 });
    await queryInterface.bulkDelete('buses', { id: IDS.bus2 });
  }
};

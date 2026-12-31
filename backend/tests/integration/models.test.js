import crypto from 'node:crypto';
import {
  sequelize,
  models,
  User,
  BusOperator,
  Bus,
  BusSeat,
  Station,
  Route,
  Trip,
  TripSeat,
  FareRule,
  FareVersion,
  Booking,
  BookingSeat
} from '../../src/models/index.js';

describe('Phase 2A PostgreSQL Models & Seat-Lock Constraints', () => {
  afterAll(async () => {
    await sequelize.close();
  });

  test('all 26 Sequelize models (25 Phase 2 entities + SystemMeta) are registered', () => {
    const expected = [
      'SystemMeta',
      'User',
      'RefreshToken',
      'BusOperator',
      'OperatorStaff',
      'Bus',
      'BusSeat',
      'Station',
      'Route',
      'Trip',
      'TripSeat',
      'FareRule',
      'FareVersion',
      'BusPassPlan',
      'BusPass',
      'PassUsage',
      'Booking',
      'BookingSeat',
      'Payment',
      'Ticket',
      'TicketValidation',
      'Refund',
      'Notification',
      'AuditLog',
      'TransactionalOutboxEvent',
      'IdempotencyRecord'
    ];
    for (const name of expected) {
      expect(models[name]).toBeDefined();
    }
  });

  test('PostgreSQL partial unique index prevents concurrent active locks on the same trip seat', async () => {
    const suffix = crypto.randomUUID().slice(0, 8);
    const tx = await sequelize.transaction();
    try {
      const user = await User.create(
        {
          email: `constraint.${suffix}@test.local`,
          passwordHash: 'hash',
          fullName: 'Constraint Tester',
          role: 'OPERATOR'
        },
        { transaction: tx }
      );
      const operator = await BusOperator.create(
        {
          ownerUserId: user.id,
          name: `Test Operator ${suffix}`,
          code: `OP-${suffix}`,
          contactEmail: `op.${suffix}@test.local`,
          contactPhone: '+251900000000',
          licenseNumber: `LIC-${suffix}`
        },
        { transaction: tx }
      );
      const bus = await Bus.create(
        {
          operatorId: operator.id,
          plateNumber: `PLT-${suffix}`,
          model: 'Yutong',
          totalSeats: 1
        },
        { transaction: tx }
      );
      const busSeat = await BusSeat.create(
        { busId: bus.id, seatNumber: '1A', rowIndex: 1, columnIndex: 1 },
        { transaction: tx }
      );
      const stA = await Station.create(
        { name: `Origin ${suffix}`, city: 'Addis', code: `ORG-${suffix}` },
        { transaction: tx }
      );
      const stB = await Station.create(
        { name: `Dest ${suffix}`, city: 'Adama', code: `DST-${suffix}` },
        { transaction: tx }
      );
      const route = await Route.create(
        {
          operatorId: operator.id,
          originStationId: stA.id,
          destinationStationId: stB.id,
          routeCode: `RT-${suffix}`,
          name: 'Test Route',
          distanceKm: 100,
          estimatedDurationMinutes: 90
        },
        { transaction: tx }
      );
      const departure = new Date(Date.now() + 3600 * 1000);
      const arrival = new Date(Date.now() + 7200 * 1000);
      const trip = await Trip.create(
        {
          operatorId: operator.id,
          routeId: route.id,
          busId: bus.id,
          departureTime: departure,
          arrivalTime: arrival,
          availableSeats: 1
        },
        { transaction: tx }
      );
      const tripSeat = await TripSeat.create(
        {
          tripId: trip.id,
          busSeatId: busSeat.id,
          seatNumber: '1A'
        },
        { transaction: tx }
      );
      const fareRule = await FareRule.create(
        { operatorId: operator.id, routeId: route.id },
        { transaction: tx }
      );
      const fareVersion = await FareVersion.create(
        {
          fareRuleId: fareRule.id,
          versionNumber: 1,
          baseFareMinor: 10000,
          finalFareMinor: 10000,
          effectiveFrom: new Date(),
          createdBy: user.id
        },
        { transaction: tx }
      );
      const b1 = await Booking.create(
        {
          bookingReference: `BKG1-${suffix}`,
          userId: user.id,
          tripId: trip.id,
          fareVersionId: fareVersion.id,
          passengerName: 'P1',
          passengerPhone: '+251911111111',
          passengerEmail: `p1.${suffix}@test.local`,
          seatCount: 1,
          baseAmountMinor: 10000,
          totalAmountMinor: 10000,
          fareSnapshot: { finalFareMinor: 10000 },
          expiresAt: arrival
        },
        { transaction: tx }
      );
      const b2 = await Booking.create(
        {
          bookingReference: `BKG2-${suffix}`,
          userId: user.id,
          tripId: trip.id,
          fareVersionId: fareVersion.id,
          passengerName: 'P2',
          passengerPhone: '+251922222222',
          passengerEmail: `p2.${suffix}@test.local`,
          seatCount: 1,
          baseAmountMinor: 10000,
          totalAmountMinor: 10000,
          fareSnapshot: { finalFareMinor: 10000 },
          expiresAt: arrival
        },
        { transaction: tx }
      );

      await BookingSeat.create(
        {
          bookingId: b1.id,
          tripId: trip.id,
          tripSeatId: tripSeat.id,
          seatNumber: '1A',
          unitFareMinor: 10000,
          isActiveLock: true
        },
        { transaction: tx }
      );

      // Second active lock for the same tripSeatId must fail at the database level
      await expect(
        BookingSeat.create(
          {
            bookingId: b2.id,
            tripId: trip.id,
            tripSeatId: tripSeat.id,
            seatNumber: '1A',
            unitFareMinor: 10000,
            isActiveLock: true
          },
          { transaction: tx }
        )
      ).rejects.toThrow();
    } finally {
      await tx.rollback();
    }
  });
});

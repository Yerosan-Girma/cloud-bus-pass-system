import { Sequelize } from 'sequelize';
import { sequelize } from '../config/database.js';
import { defineSystemMetaModel } from './systemMeta.model.js';
import { defineUserModel } from './user.model.js';
import { defineRefreshTokenModel } from './refreshToken.model.js';
import { defineBusOperatorModel } from './busOperator.model.js';
import { defineOperatorStaffModel } from './operatorStaff.model.js';
import { defineBusModel } from './bus.model.js';
import { defineBusSeatModel } from './busSeat.model.js';
import { defineStationModel } from './station.model.js';
import { defineRouteModel } from './route.model.js';
import { defineTripModel } from './trip.model.js';
import { defineTripSeatModel } from './tripSeat.model.js';
import { defineFareRuleModel } from './fareRule.model.js';
import { defineFareVersionModel } from './fareVersion.model.js';
import { defineBusPassPlanModel } from './busPassPlan.model.js';
import { defineBusPassModel } from './busPass.model.js';
import { definePassUsageModel } from './passUsage.model.js';
import { defineBookingModel } from './booking.model.js';
import { defineBookingSeatModel } from './bookingSeat.model.js';
import { definePaymentModel } from './payment.model.js';
import { defineTicketModel } from './ticket.model.js';
import { defineTicketValidationModel } from './ticketValidation.model.js';
import { defineRefundModel } from './refund.model.js';
import { defineNotificationModel } from './notification.model.js';
import { defineAuditLogModel } from './auditLog.model.js';
import { defineTransactionalOutboxEventModel } from './transactionalOutboxEvent.model.js';
import { defineIdempotencyRecordModel } from './idempotencyRecord.model.js';

export const SystemMeta = defineSystemMetaModel(sequelize);
export const User = defineUserModel(sequelize);
export const RefreshToken = defineRefreshTokenModel(sequelize);
export const BusOperator = defineBusOperatorModel(sequelize);
export const OperatorStaff = defineOperatorStaffModel(sequelize);
export const Bus = defineBusModel(sequelize);
export const BusSeat = defineBusSeatModel(sequelize);
export const Station = defineStationModel(sequelize);
export const Route = defineRouteModel(sequelize);
export const Trip = defineTripModel(sequelize);
export const TripSeat = defineTripSeatModel(sequelize);
export const FareRule = defineFareRuleModel(sequelize);
export const FareVersion = defineFareVersionModel(sequelize);
export const BusPassPlan = defineBusPassPlanModel(sequelize);
export const BusPass = defineBusPassModel(sequelize);
export const PassUsage = definePassUsageModel(sequelize);
export const Booking = defineBookingModel(sequelize);
export const BookingSeat = defineBookingSeatModel(sequelize);
export const Payment = definePaymentModel(sequelize);
export const Ticket = defineTicketModel(sequelize);
export const TicketValidation = defineTicketValidationModel(sequelize);
export const Refund = defineRefundModel(sequelize);
export const Notification = defineNotificationModel(sequelize);
export const AuditLog = defineAuditLogModel(sequelize);
export const TransactionalOutboxEvent = defineTransactionalOutboxEventModel(sequelize);
export const IdempotencyRecord = defineIdempotencyRecordModel(sequelize);

// User & Auth associations
User.hasMany(RefreshToken, { foreignKey: 'userId', as: 'refreshTokens' });
RefreshToken.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Operator & Staff associations
User.hasMany(BusOperator, { foreignKey: 'ownerUserId', as: 'ownedOperators' });
BusOperator.belongsTo(User, { foreignKey: 'ownerUserId', as: 'owner' });

BusOperator.hasMany(OperatorStaff, { foreignKey: 'operatorId', as: 'staffMembers' });
OperatorStaff.belongsTo(BusOperator, { foreignKey: 'operatorId', as: 'operator' });
User.hasMany(OperatorStaff, { foreignKey: 'userId', as: 'operatorAssignments' });
OperatorStaff.belongsTo(User, { foreignKey: 'userId', as: 'user' });

// Fleet & Seat layout associations
BusOperator.hasMany(Bus, { foreignKey: 'operatorId', as: 'buses' });
Bus.belongsTo(BusOperator, { foreignKey: 'operatorId', as: 'operator' });

Bus.hasMany(BusSeat, { foreignKey: 'busId', as: 'seats' });
BusSeat.belongsTo(Bus, { foreignKey: 'busId', as: 'bus' });

// Stations, Routes & Trips
BusOperator.hasMany(Route, { foreignKey: 'operatorId', as: 'routes' });
Route.belongsTo(BusOperator, { foreignKey: 'operatorId', as: 'operator' });
Route.belongsTo(Station, { foreignKey: 'originStationId', as: 'originStation' });
Route.belongsTo(Station, { foreignKey: 'destinationStationId', as: 'destinationStation' });

BusOperator.hasMany(Trip, { foreignKey: 'operatorId', as: 'trips' });
Trip.belongsTo(BusOperator, { foreignKey: 'operatorId', as: 'operator' });
Route.hasMany(Trip, { foreignKey: 'routeId', as: 'trips' });
Trip.belongsTo(Route, { foreignKey: 'routeId', as: 'route' });
Bus.hasMany(Trip, { foreignKey: 'busId', as: 'trips' });
Trip.belongsTo(Bus, { foreignKey: 'busId', as: 'bus' });
Trip.belongsTo(User, { foreignKey: 'inspectorUserId', as: 'inspector' });

Trip.hasMany(TripSeat, { foreignKey: 'tripId', as: 'tripSeats' });
TripSeat.belongsTo(Trip, { foreignKey: 'tripId', as: 'trip' });
TripSeat.belongsTo(BusSeat, { foreignKey: 'busSeatId', as: 'busSeat' });

// Fares
Route.hasMany(FareRule, { foreignKey: 'routeId', as: 'fareRules' });
FareRule.belongsTo(Route, { foreignKey: 'routeId', as: 'route' });
FareRule.belongsTo(BusOperator, { foreignKey: 'operatorId', as: 'operator' });
FareRule.hasMany(FareVersion, { foreignKey: 'fareRuleId', as: 'versions' });
FareVersion.belongsTo(FareRule, { foreignKey: 'fareRuleId', as: 'fareRule' });
FareVersion.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });

// Bookings, Payments, Tickets & Refunds
User.hasMany(Booking, { foreignKey: 'userId', as: 'bookings' });
Booking.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Trip.hasMany(Booking, { foreignKey: 'tripId', as: 'bookings' });
Booking.belongsTo(Trip, { foreignKey: 'tripId', as: 'trip' });
Booking.belongsTo(FareVersion, { foreignKey: 'fareVersionId', as: 'fareVersion' });

Booking.hasMany(BookingSeat, { foreignKey: 'bookingId', as: 'bookingSeats' });
BookingSeat.belongsTo(Booking, { foreignKey: 'bookingId', as: 'booking' });
BookingSeat.belongsTo(Trip, { foreignKey: 'tripId', as: 'trip' });
BookingSeat.belongsTo(TripSeat, { foreignKey: 'tripSeatId', as: 'tripSeat' });

Booking.hasMany(Payment, { foreignKey: 'bookingId', as: 'payments' });
Payment.belongsTo(Booking, { foreignKey: 'bookingId', as: 'booking' });
BusPass.hasMany(Payment, { foreignKey: 'busPassId', as: 'payments' });
Payment.belongsTo(BusPass, { foreignKey: 'busPassId', as: 'busPass' });
Payment.belongsTo(User, { foreignKey: 'userId', as: 'user' });

Booking.hasMany(Ticket, { foreignKey: 'bookingId', as: 'tickets' });
Ticket.belongsTo(Booking, { foreignKey: 'bookingId', as: 'booking' });
Ticket.belongsTo(Trip, { foreignKey: 'tripId', as: 'trip' });
Ticket.belongsTo(User, { foreignKey: 'userId', as: 'user' });

Ticket.hasMany(TicketValidation, { foreignKey: 'ticketId', as: 'validations' });
TicketValidation.belongsTo(Ticket, { foreignKey: 'ticketId', as: 'ticket' });
TicketValidation.belongsTo(Trip, { foreignKey: 'tripId', as: 'trip' });
TicketValidation.belongsTo(User, { foreignKey: 'inspectorId', as: 'inspector' });

Booking.hasMany(Refund, { foreignKey: 'bookingId', as: 'refunds' });
Refund.belongsTo(Booking, { foreignKey: 'bookingId', as: 'booking' });
Payment.hasMany(Refund, { foreignKey: 'paymentId', as: 'refunds' });
Refund.belongsTo(Payment, { foreignKey: 'paymentId', as: 'payment' });
Refund.belongsTo(User, { foreignKey: 'requestedBy', as: 'requester' });
Refund.belongsTo(User, { foreignKey: 'reviewedBy', as: 'reviewer' });

// Bus Passes
BusPassPlan.belongsTo(BusOperator, { foreignKey: 'operatorId', as: 'operator' });
BusPassPlan.belongsTo(Route, { foreignKey: 'routeId', as: 'route' });
BusPassPlan.hasMany(BusPass, { foreignKey: 'planId', as: 'passes' });
BusPass.belongsTo(BusPassPlan, { foreignKey: 'planId', as: 'plan' });
BusPass.belongsTo(User, { foreignKey: 'userId', as: 'user' });
BusPass.hasMany(PassUsage, { foreignKey: 'busPassId', as: 'usages' });
PassUsage.belongsTo(BusPass, { foreignKey: 'busPassId', as: 'busPass' });
PassUsage.belongsTo(Trip, { foreignKey: 'tripId', as: 'trip' });
PassUsage.belongsTo(User, { foreignKey: 'inspectorId', as: 'inspector' });

// Notifications, Audit, Idempotency
User.hasMany(Notification, { foreignKey: 'userId', as: 'notifications' });
Notification.belongsTo(User, { foreignKey: 'userId', as: 'user' });
AuditLog.belongsTo(User, { foreignKey: 'actorUserId', as: 'actor' });
IdempotencyRecord.belongsTo(User, { foreignKey: 'userId', as: 'user' });

export const models = {
  SystemMeta,
  User,
  RefreshToken,
  BusOperator,
  OperatorStaff,
  Bus,
  BusSeat,
  Station,
  Route,
  Trip,
  TripSeat,
  FareRule,
  FareVersion,
  BusPassPlan,
  BusPass,
  PassUsage,
  Booking,
  BookingSeat,
  Payment,
  Ticket,
  TicketValidation,
  Refund,
  Notification,
  AuditLog,
  TransactionalOutboxEvent,
  IdempotencyRecord
};

export { sequelize, Sequelize };

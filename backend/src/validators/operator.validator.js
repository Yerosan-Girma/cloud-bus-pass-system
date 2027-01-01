import Joi from 'joi';
import { BUS_STATUS, STAFF_ROLE, TRIP_STATUS } from '../constants/index.js';

export const createOperatorSchema = {
  body: Joi.object({
    ownerUserId: Joi.string().uuid().optional(),
    ownerEmail: Joi.string().trim().email({ tlds: { allow: false } }).optional(),
    name: Joi.string().trim().min(2).max(160).required(),
    code: Joi.string().trim().min(2).max(40).required(),
    contactEmail: Joi.string().trim().email({ tlds: { allow: false } }).required(),
    contactPhone: Joi.string().trim().min(7).max(32).required(),
    licenseNumber: Joi.string().trim().min(3).max(80).required(),
    logoS3Key: Joi.string().max(255).allow(null, '').optional()
  }).or('ownerUserId', 'ownerEmail')
};

export const updateOperatorSchema = {
  params: Joi.object({ id: Joi.string().uuid().required() }),
  body: Joi.object({
    name: Joi.string().trim().min(2).max(160).optional(),
    contactEmail: Joi.string().trim().email({ tlds: { allow: false } }).optional(),
    contactPhone: Joi.string().trim().min(7).max(32).optional(),
    status: Joi.string().valid('ACTIVE', 'SUSPENDED', 'PENDING').optional(),
    logoS3Key: Joi.string().max(255).allow(null, '').optional()
  }).min(1)
};

export const assignStaffSchema = {
  body: Joi.object({
    operatorId: Joi.string().uuid().optional(),
    userId: Joi.string().uuid().optional(),
    email: Joi.string().trim().email({ tlds: { allow: false } }).optional(),
    staffRole: Joi.string().valid(...Object.values(STAFF_ROLE)).required(),
    isActive: Joi.boolean().default(true)
  }).or('userId', 'email')
};

export const createStationSchema = {
  body: Joi.object({
    name: Joi.string().trim().min(2).max(150).required(),
    city: Joi.string().trim().min(2).max(100).required(),
    code: Joi.string().trim().min(2).max(32).required(),
    address: Joi.string().trim().max(255).allow(null, '').optional(),
    latitude: Joi.number().min(-90).max(90).optional(),
    longitude: Joi.number().min(-180).max(180).optional()
  })
};

export const updateStationSchema = {
  params: Joi.object({ id: Joi.string().uuid().required() }),
  body: Joi.object({
    name: Joi.string().trim().min(2).max(150).optional(),
    city: Joi.string().trim().min(2).max(100).optional(),
    address: Joi.string().trim().max(255).allow(null, '').optional(),
    isActive: Joi.boolean().optional()
  }).min(1)
};

export const createBusSchema = {
  body: Joi.object({
    operatorId: Joi.string().uuid().optional(),
    plateNumber: Joi.string().trim().min(3).max(40).required(),
    model: Joi.string().trim().min(2).max(120).required(),
    seatLayoutType: Joi.string().valid('STANDARD_2X2', 'VIP_2X1', 'MINIBUS').default('STANDARD_2X2'),
    totalSeats: Joi.number().integer().min(4).max(80).required(),
    amenities: Joi.object().default({}),
    imageS3Key: Joi.string().max(255).allow(null, '').optional(),
    seats: Joi.array()
      .items(
        Joi.object({
          seatNumber: Joi.string().trim().max(16).required(),
          rowIndex: Joi.number().integer().min(1).required(),
          columnIndex: Joi.number().integer().min(1).required(),
          seatType: Joi.string().valid('REGULAR', 'VIP', 'ACCESSIBLE').default('REGULAR'),
          isActive: Joi.boolean().default(true)
        })
      )
      .optional()
  })
};

export const updateBusSchema = {
  params: Joi.object({ busId: Joi.string().uuid().required() }),
  body: Joi.object({
    model: Joi.string().trim().min(2).max(120).optional(),
    amenities: Joi.object().optional(),
    imageS3Key: Joi.string().max(255).allow(null, '').optional(),
    status: Joi.string().valid(...Object.values(BUS_STATUS)).optional()
  }).min(1)
};

export const configureBusSeatsSchema = {
  params: Joi.object({ busId: Joi.string().uuid().required() }),
  body: Joi.object({
    seats: Joi.array()
      .min(1)
      .items(
        Joi.object({
          seatNumber: Joi.string().trim().max(16).required(),
          rowIndex: Joi.number().integer().min(1).required(),
          columnIndex: Joi.number().integer().min(1).required(),
          seatType: Joi.string().valid('REGULAR', 'VIP', 'ACCESSIBLE').default('REGULAR'),
          isActive: Joi.boolean().default(true)
        })
      )
      .required()
  })
};

export const createRouteSchema = {
  body: Joi.object({
    operatorId: Joi.string().uuid().optional(),
    originStationId: Joi.string().uuid().required(),
    destinationStationId: Joi.string().uuid().required(),
    routeCode: Joi.string().trim().min(2).max(40).required(),
    name: Joi.string().trim().min(2).max(180).required(),
    distanceKm: Joi.number().positive().max(10000).required(),
    estimatedDurationMinutes: Joi.number().integer().positive().max(10080).required()
  })
};

export const updateRouteSchema = {
  params: Joi.object({ routeId: Joi.string().uuid().required() }),
  body: Joi.object({
    name: Joi.string().trim().min(2).max(180).optional(),
    distanceKm: Joi.number().positive().optional(),
    estimatedDurationMinutes: Joi.number().integer().positive().optional(),
    isActive: Joi.boolean().optional()
  }).min(1)
};

export const scheduleTripSchema = {
  body: Joi.object({
    operatorId: Joi.string().uuid().optional(),
    routeId: Joi.string().uuid().required(),
    busId: Joi.string().uuid().required(),
    inspectorUserId: Joi.string().uuid().allow(null).optional(),
    departureTime: Joi.date().iso().required(),
    arrivalTime: Joi.date().iso().required()
  })
};

export const updateTripSchema = {
  params: Joi.object({ tripId: Joi.string().uuid().required() }),
  body: Joi.object({
    busId: Joi.string().uuid().optional(),
    inspectorUserId: Joi.string().uuid().allow(null).optional(),
    departureTime: Joi.date().iso().optional(),
    arrivalTime: Joi.date().iso().optional(),
    status: Joi.string().valid(...Object.values(TRIP_STATUS)).optional()
  }).min(1)
};

export const cancelTripSchema = {
  params: Joi.object({ tripId: Joi.string().uuid().required() }),
  body: Joi.object({
    reason: Joi.string().trim().min(3).max(255).required()
  })
};

export const upsertFareSchema = {
  body: Joi.object({
    operatorId: Joi.string().uuid().optional(),
    routeId: Joi.string().uuid().required(),
    seatType: Joi.string().valid('REGULAR', 'VIP', 'ACCESSIBLE').default('REGULAR'),
    baseFareMinor: Joi.number().integer().min(0).required(),
    discountMinor: Joi.number().integer().min(0).default(0),
    serviceFeeMinor: Joi.number().integer().min(0).default(0),
    currency: Joi.string().valid('ETB', 'USD').default('ETB')
  })
};

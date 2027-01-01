import { tripRepository } from '../../repositories/trip.repository.js';
import { routeRepository } from '../../repositories/route.repository.js';
import { stationRepository } from '../../repositories/station.repository.js';
import { ApiError } from '../../utils/ApiError.js';
import { HTTP_STATUS } from '../../constants/index.js';

export class TripService {
  constructor({
    trips = tripRepository,
    routes = routeRepository,
    stations = stationRepository
  } = {}) {
    this.trips = trips;
    this.routes = routes;
    this.stations = stations;
  }

  async searchTrips(filters) {
    const cleanOrigin = String(filters?.origin || '').trim().toLowerCase();
    const cleanDest = String(filters?.destination || '').trim().toLowerCase();
    if (cleanOrigin && cleanDest && cleanOrigin === cleanDest) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Departure and destination locations must differ', {
        code: 'SAME_ORIGIN_DESTINATION'
      });
    }
    return this.trips.searchPublic(filters);
  }

  async getTripDetails(tripId) {
    const trip = await this.trips.findDetailsById(tripId);
    if (!trip) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Trip not found', { code: 'TRIP_NOT_FOUND' });
    }
    return trip;
  }

  async getTripSeats(tripId) {
    const trip = await this.trips.findByPk(tripId);
    if (!trip) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Trip not found', { code: 'TRIP_NOT_FOUND' });
    }
    const seats = await this.trips.getSeatLayout(tripId);
    return {
      tripId: trip.id,
      status: trip.status,
      availableSeats: seats.filter((s) => s.status === 'AVAILABLE').length,
      seats
    };
  }

  async getPopularRoutes() {
    return this.routes.listPopularRoutes(6);
  }

  async listStations(filters) {
    return this.stations.listActive(filters);
  }
}

export const tripService = new TripService();

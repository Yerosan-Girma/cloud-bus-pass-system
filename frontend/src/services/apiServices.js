import { apiClient } from './apiClient.js';

function cleanQueryParams(params = {}) {
  return Object.fromEntries(
    Object.entries(params || {}).filter(([, val]) => val !== '' && val !== null && val !== undefined)
  );
}

export const authService = {
  async login(payload) {
    const { data } = await apiClient.post('/auth/login', payload);
    return data.data;
  },
  async register(payload) {
    const { data } = await apiClient.post('/auth/register', payload);
    return data.data;
  },
  async logout(accessTokenOverride = null) {
    const config = accessTokenOverride
      ? { headers: { Authorization: `Bearer ${accessTokenOverride}` } }
      : {};
    const { data } = await apiClient.post('/auth/logout', {}, config);
    return data.data;
  },
  async getMe() {
    const { data } = await apiClient.get('/auth/me');
    return data.data.user;
  },
  async updateMe(payload) {
    const { data } = await apiClient.patch('/auth/me', payload);
    return data.data.user;
  },
  async verifyEmail(code) {
    return code ? apiClient.post('/auth/verification/confirm', { code }) : apiClient.post('/auth/verification');
  },
  async forgotPassword(email) {
    const { data } = await apiClient.post('/auth/forgot-password', { email });
    return data;
  },
  async resetPassword(payload) {
    const { data } = await apiClient.post('/auth/reset-password', payload);
    return data;
  }
};

export const tripService = {
  async searchTrips(params) {
    const cleanParams = cleanQueryParams(params);
    const { data } = await apiClient.get('/trips', { params: cleanParams });
    return data;
  },
  async getPopularRoutes() {
    const { data } = await apiClient.get('/trips/popular-routes');
    return data.data;
  },
  async getTripDetails(tripId) {
    const { data } = await apiClient.get(`/trips/${tripId}`);
    return data.data.trip;
  },
  async getTripSeats(tripId) {
    const { data } = await apiClient.get(`/trips/${tripId}/seats`);
    return data.data;
  },
  async listStations(params = {}) {
    const { data } = await apiClient.get('/stations', { params });
    return data.data;
  }
};

export const bookingService = {
  async createBooking(payload) {
    const { data } = await apiClient.post('/bookings', payload);
    return data.data;
  },
  async listMyBookings(params = {}) {
    const { data } = await apiClient.get('/bookings/me', { params });
    return data;
  },
  async getBookingById(bookingId) {
    const { data } = await apiClient.get(`/bookings/${bookingId}`);
    return data.data.booking;
  },
  async cancelBooking(bookingId, reason) {
    const { data } = await apiClient.post(`/bookings/${bookingId}/cancel`, { reason });
    return data.data.booking;
  }
};

export const paymentService = {
  async initiatePayment(payload) {
    const { data } = await apiClient.post('/payments/initiate', payload);
    return data.data;
  },
  async simulateWebhook(paymentId, payload) {
    const { data } = await apiClient.post(`/payments/${paymentId}/simulate`, payload);
    return data.data;
  },
  async getPaymentById(paymentId) {
    const { data } = await apiClient.get(`/payments/${paymentId}`);
    return data.data.payment;
  },
  async listMyPayments(params = {}) {
    const { data } = await apiClient.get('/payments/me', { params });
    return data;
  },
  async requestRefund(payload) {
    const { data } = await apiClient.post('/refunds', payload);
    return data.data.refund;
  },
  async listMyRefunds() {
    const { data } = await apiClient.get('/refunds/me');
    return data;
  }
};

export const ticketService = {
  async listMyTickets(params = {}) {
    const { data } = await apiClient.get('/tickets/me', { params });
    return data;
  },
  async getTicketById(ticketId) {
    const { data } = await apiClient.get(`/tickets/${ticketId}`);
    return data.data;
  },
  async getDownloadUrl(ticketId) {
    const { data } = await apiClient.get(`/tickets/${ticketId}/download`);
    return data.data;
  },
  async downloadPdfBlob(ticketId) {
    const response = await apiClient.get(`/tickets/${ticketId}/pdf`, { responseType: 'blob' });
    return response.data;
  },
  async reissueTicket(ticketId, reason) {
    const { data } = await apiClient.post(`/tickets/${ticketId}/reissue`, { reason });
    return data.data;
  },
  async validateTicket(payload) {
    const { data } = await apiClient.post('/tickets/validate', payload);
    return data.data;
  }
};

export const passService = {
  async listPlans(params = {}) {
    const { data } = await apiClient.get('/passes/plans', { params });
    return data.data;
  },
  async createPlan(payload) {
    const { data } = await apiClient.post('/passes/plans', payload);
    return data.data.plan;
  },
  async purchasePass(payload) {
    const { data } = await apiClient.post('/passes/purchase', payload);
    return data.data;
  },
  async listMyPasses(params = {}) {
    const { data } = await apiClient.get('/passes/me', { params });
    return data;
  },
  async getPassById(passId) {
    const { data } = await apiClient.get(`/passes/${passId}`);
    return data.data.busPass;
  },
  async activatePass(passId) {
    const { data } = await apiClient.post(`/passes/${passId}/activate`, {});
    return data.data.busPass;
  },
  async renewPass(passId, payload) {
    const { data } = await apiClient.post(`/passes/${passId}/renew`, payload);
    return data.data;
  },
  async validatePass(payload) {
    const { data } = await apiClient.post('/passes/validate', payload);
    return data.data;
  },
  async revokePass(passId, reason) {
    const { data } = await apiClient.post(`/passes/${passId}/revoke`, { reason });
    return data.data.busPass;
  }
};

export const operatorService = {
  async getMyOperators() {
    const { data } = await apiClient.get('/operator/me');
    return data.data;
  },
  async listBuses(params = {}) {
    const { data } = await apiClient.get('/operator/buses', { params });
    return data.data;
  },
  async createBus(payload) {
    const { data } = await apiClient.post('/operator/buses', payload);
    return data.data.bus;
  },
  async updateBus(busId, payload) {
    const { data } = await apiClient.patch(`/operator/buses/${busId}`, payload);
    return data.data.bus;
  },
  async configureBusSeats(busId, seats) {
    const { data } = await apiClient.put(`/operator/buses/${busId}/seats`, { seats });
    return data.data.bus;
  },
  async uploadAsset(payload) {
    const { data } = await apiClient.post('/uploads/assets', payload);
    return data.data;
  },
  async createStation(payload) {
    const { data } = await apiClient.post('/operator/stations', payload);
    return data.data.station;
  },
  async listRoutes(params = {}) {
    const { data } = await apiClient.get('/operator/routes', { params });
    return data.data;
  },
  async createRoute(payload) {
    const { data } = await apiClient.post('/operator/routes', payload);
    return data.data.route;
  },
  async updateRoute(routeId, payload) {
    const { data } = await apiClient.patch(`/operator/routes/${routeId}`, payload);
    return data.data.route;
  },
  async getRouteFares(routeId) {
    const { data } = await apiClient.get(`/operator/fares/${routeId}`);
    return data.data;
  },
  async upsertFare(payload) {
    const { data } = await apiClient.post('/operator/fares', payload);
    return data.data;
  },
  async listTrips(params = {}) {
    const { data } = await apiClient.get('/operator/trips', { params });
    return data.data;
  },
  async createTrip(payload) {
    const { data } = await apiClient.post('/operator/trips', payload);
    return data.data.trip;
  },
  async updateTrip(tripId, payload) {
    const { data } = await apiClient.patch(`/operator/trips/${tripId}`, payload);
    return data.data.trip;
  },
  async cancelTrip(tripId, reason) {
    const { data } = await apiClient.post(`/operator/trips/${tripId}/cancel`, { reason });
    return data.data.trip;
  },
  async getTripBookings(tripId) {
    const { data } = await apiClient.get('/operator/trips/' + tripId + '/bookings');
    return data.data;
  },
  async getManifest(tripId) {
    const { data } = await apiClient.get(`/operator/trips/${tripId}/manifest`);
    return data.data;
  },
  async listStaff(params = {}) {
    const { data } = await apiClient.get('/operator/staff', { params });
    return data.data;
  },
  async assignStaff(payload) {
    const { data } = await apiClient.post('/operator/staff', payload);
    return data.data.staff;
  },
  async getRevenueReport(params = {}) {
    const { data } = await apiClient.get('/operator/reports/revenue', { params });
    return data.data;
  }
};

export const inspectorService = {
  async listAssignedTrips() {
    const { data } = await apiClient.get('/inspector/trips');
    return data.data;
  },
  async listValidationHistory(params = {}) {
    const { data } = await apiClient.get('/inspector/validations', { params });
    return data.data;
  }
};

export const notificationService = {
  async listMine(params = {}) {
    const { data } = await apiClient.get('/notifications/me', { params });
    return data;
  },
  async markRead(id) {
    const { data } = await apiClient.patch(`/notifications/${id}/read`, {});
    return data.data.notification;
  },
  async markAllRead() {
    const { data } = await apiClient.post('/notifications/read-all', {});
    return data.data;
  }
};

export const adminService = {
  async getDashboard() {
    const { data } = await apiClient.get('/admin/dashboard');
    return data.data;
  },
  async listUsers(params = {}) {
    const { data } = await apiClient.get('/admin/users', { params });
    return data;
  },
  async createUser(payload) {
    const { data } = await apiClient.post('/admin/users', payload);
    return data.data;
  },
  async updateUserStatus(userId, status, reason = '') {
    const { data } = await apiClient.patch(`/admin/users/${userId}/status`, { status, reason });
    return data.data.user;
  },
  async updateUserRole(userId, role, operatorId = null) {
    const { data } = await apiClient.patch(`/admin/users/${userId}/role`, {
      role,
      ...(operatorId ? { operatorId } : {})
    });
    return data.data.user;
  },
  async listOperators(params = {}) {
    const { data } = await apiClient.get('/admin/operators', { params });
    return data.data;
  },
  async createOperator(payload) {
    const { data } = await apiClient.post('/admin/operators', payload);
    return data.data.operator;
  },
  async updateOperator(id, payload) {
    const { data } = await apiClient.patch(`/admin/operators/${id}`, payload);
    return data.data.operator;
  },
  async createStation(payload) {
    const { data } = await apiClient.post('/admin/stations', payload);
    return data.data.station;
  },
  async updateStation(id, payload) {
    const { data } = await apiClient.patch(`/admin/stations/${id}`, payload);
    return data.data.station;
  },
  async listRefunds(params = {}) {
    const { data } = await apiClient.get('/admin/refunds', { params });
    return data;
  },
  async processRefund(refundId, payload) {
    const { data } = await apiClient.post(`/admin/refunds/${refundId}/process`, payload);
    return data.data.refund;
  },
  async listAuditLogs(params = {}) {
    const { data } = await apiClient.get('/admin/audit-logs', { params });
    return data;
  },
  async retryOutbox() {
    const { data } = await apiClient.post('/admin/outbox/retry', {});
    return data.data;
  },
  async exportReport(format = 'json') {
    const { data } = await apiClient.post(`/admin/reports/export?format=${format}`, {});
    return data.data;
  },
  async listBookings(params = {}) {
    const { data } = await apiClient.get('/admin/bookings', { params: cleanQueryParams(params) });
    return data;
  },
  async listTickets(params = {}) {
    const { data } = await apiClient.get('/admin/tickets', { params: cleanQueryParams(params) });
    return data;
  },
  async listPayments(params = {}) {
    const { data } = await apiClient.get('/admin/payments', { params: cleanQueryParams(params) });
    return data;
  },
  async listPasses(params = {}) {
    const { data } = await apiClient.get('/admin/passes', { params: cleanQueryParams(params) });
    return data;
  }
};

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate, Counter } from 'k6/metrics';

const homeDuration = new Trend('home_page_duration');
const loginDuration = new Trend('login_duration');
const bookingDuration = new Trend('booking_create_duration');
const paymentDuration = new Trend('payment_simulate_duration');
const dashboardDuration = new Trend('dashboard_read_duration');
const qrValidateDuration = new Trend('qr_validate_duration');
const unexpectedErrorRate = new Rate('unexpected_error_rate');
const bookingSuccessCount = new Counter('booking_success_count');
const expectedConflictCount = new Counter('expected_conflict_count');

export const options = {
  stages: [
    { duration: '10s', target: 10 },
    { duration: '15s', target: 50 },
    { duration: '15s', target: 100 },
    { duration: '10s', target: 0 }
  ],
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    unexpected_error_rate: ['rate<0.01'],
    dashboard_read_duration: ['p(95)<500'],
    booking_create_duration: ['p(95)<1000']
  }
};

const API_BASE = __ENV.API_BASE_URL || 'http://host.docker.internal:5001';
const FRONTEND_BASE = __ENV.FRONTEND_URL || 'http://host.docker.internal:5173';
const TRIP_ID = __ENV.TRIP_ID;
const PAX_EMAIL = __ENV.PAX_EMAIL;
const PAX_PASSWORD = __ENV.PAX_PASSWORD;
const INSP_EMAIL = __ENV.INSP_EMAIL;
const INSP_PASSWORD = __ENV.INSP_PASSWORD;

const conflictOkCallback = http.expectedStatuses({ min: 200, max: 299 }, 409);

export function setup() {
  const paxLogin = http.post(
    `${API_BASE}/api/v1/auth/login`,
    JSON.stringify({ email: PAX_EMAIL, password: PAX_PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  const inspLogin = http.post(
    `${API_BASE}/api/v1/auth/login`,
    JSON.stringify({ email: INSP_EMAIL, password: INSP_PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  const seatsRes = http.get(`${API_BASE}/api/v1/trips/${TRIP_ID}/seats`);
  const seats = seatsRes.json('data.seats') || [];
  return {
    paxToken: paxLogin.json('data.accessToken'),
    inspToken: inspLogin.json('data.accessToken'),
    seatIds: seats.filter((s) => s.status === 'AVAILABLE').map((s) => s.id)
  };
}

export default function (data) {
  let hasUnexpectedErr = false;

  // 1. Homepage load + public search
  const homeRes = http.get(`${FRONTEND_BASE}/`, { headers: { Host: 'localhost:5173' } });
  homeDuration.add(homeRes.timings.duration);
  if (homeRes.status !== 200) hasUnexpectedErr = true;

  // 2. Login throughput (sampled every 10th iteration per VU so bcrypt stays realistic without drowning single-box CPU)
  if (__ITER % 10 === 0) {
    const loginRes = http.post(
      `${API_BASE}/api/v1/auth/login`,
      JSON.stringify({ email: PAX_EMAIL, password: PAX_PASSWORD }),
      { headers: { 'Content-Type': 'application/json' } }
    );
    loginDuration.add(loginRes.timings.duration);
    if (!check(loginRes, { 'login 200': (r) => r.status === 200 })) {
      hasUnexpectedErr = true;
    }
  }

  // 3. Passenger dashboard reads
  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${data.paxToken}`
  };
  const dashRes = http.get(`${API_BASE}/api/v1/bookings/me?limit=10`, { headers: authHeaders });
  dashboardDuration.add(dashRes.timings.duration);
  if (!check(dashRes, { 'dashboard bookings 200': (r) => r.status === 200 })) {
    hasUnexpectedErr = true;
  }

  // 4. Write flow (first iteration per VU attempts booking -> mock pay -> ticket -> QR validation)
  if (__ITER === 0 && data.seatIds.length > 0) {
    const seatIdx = (__VU - 1) % data.seatIds.length;
    const bkRes = http.post(
      `${API_BASE}/api/v1/bookings`,
      JSON.stringify({
        tripId: TRIP_ID,
        seatIds: [data.seatIds[seatIdx]],
        passengerName: `Load Tester ${__VU}`,
        passengerPhone: '+251911223344',
        passengerEmail: `load.vu${__VU}@test.local`,
        idempotencyKey: `k6-bk-${Date.now()}-${__VU}-${__ITER}`
      }),
      { headers: authHeaders, responseCallback: conflictOkCallback }
    );
    bookingDuration.add(bkRes.timings.duration);

    if (bkRes.status === 409) {
      expectedConflictCount.add(1);
    } else if (bkRes.status === 201) {
      bookingSuccessCount.add(1);
      const bookingId = bkRes.json('data.booking.id');
      const initPay = http.post(
        `${API_BASE}/api/v1/payments/initiate`,
        JSON.stringify({ bookingId, idempotencyKey: `k6-pay-${bookingId}` }),
        { headers: authHeaders }
      );
      if (initPay.status === 201 || initPay.status === 200) {
        const paymentId = initPay.json('data.payment.id');
        const simPay = http.post(
          `${API_BASE}/api/v1/payments/${paymentId}/simulate`,
          JSON.stringify({ outcome: 'SUCCEEDED' }),
          { headers: authHeaders }
        );
        paymentDuration.add(simPay.timings.duration);
        if (simPay.status !== 200) hasUnexpectedErr = true;

        const ticketRes = http.get(`${API_BASE}/api/v1/bookings/${bookingId}`, { headers: authHeaders });
        const ticket = ticketRes.json('data.booking.tickets.0') || ticketRes.json('data.tickets.0');
        if (ticket && ticket.ticketReference) {
          const valRes = http.post(
            `${API_BASE}/api/v1/tickets/validate`,
            JSON.stringify({ ticketReference: ticket.ticketReference, tripId: TRIP_ID }),
            {
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${data.inspToken}`
              },
              responseCallback: conflictOkCallback
            }
          );
          qrValidateDuration.add(valRes.timings.duration);
          if (valRes.status === 409) {
            expectedConflictCount.add(1);
          } else if (valRes.status !== 200) {
            hasUnexpectedErr = true;
          }
        }
      } else {
        hasUnexpectedErr = true;
      }
    } else {
      hasUnexpectedErr = true;
    }
  }

  unexpectedErrorRate.add(hasUnexpectedErr);
  sleep(0.3);
}

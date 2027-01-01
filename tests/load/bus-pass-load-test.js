import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend, Rate } from 'k6/metrics';

const searchLatency = new Trend('search_trips_duration');
const seatsLatency = new Trend('seat_map_duration');
const healthLatency = new Trend('health_duration');
const errorRate = new Rate('api_error_rate');

const PROFILE = __ENV.LOAD_PROFILE || 'staged';

export const options =
  PROFILE === 'stress'
    ? {
        stages: [
          { duration: '15s', target: 10 },
          { duration: '20s', target: 50 },
          { duration: '20s', target: 100 },
          { duration: '20s', target: 250 },
          { duration: '20s', target: 500 },
          { duration: '15s', target: 0 }
        ],
        summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
        thresholds: {
          http_req_failed: ['rate<0.05'],
          http_req_duration: ['p(95)<1500']
        }
      }
    : {
        stages: [
          { duration: '15s', target: 10 },
          { duration: '20s', target: 50 },
          { duration: '20s', target: 100 },
          { duration: '15s', target: 0 }
        ],
        summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
        thresholds: {
          http_req_failed: ['rate<0.02'],
          http_req_duration: ['p(95)<800']
        }
      };

const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:5000';
const CONTENDED_TRIP_ID = __ENV.TRIP_ID || '80000000-0000-4000-8000-000000000001';

export default function () {
  const healthRes = http.get(`${BASE_URL}/api/v1/health`);
  const searchRes = http.get(`${BASE_URL}/api/v1/trips?origin=Addis`);
  const seatsRes = http.get(`${BASE_URL}/api/v1/trips/${CONTENDED_TRIP_ID}/seats`);

  healthLatency.add(healthRes.timings.duration);
  searchLatency.add(searchRes.timings.duration);
  seatsLatency.add(seatsRes.timings.duration);

  const ok = check(healthRes, { 'health 200': (r) => r.status === 200 }) &&
    check(searchRes, { 'search 200': (r) => r.status === 200 }) &&
    check(seatsRes, { 'seats 200 or 404': (r) => r.status === 200 || r.status === 404 });

  errorRate.add(!ok);
  sleep(0.5);
}

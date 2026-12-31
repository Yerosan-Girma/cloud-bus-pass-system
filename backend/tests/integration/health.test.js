import request from 'supertest';
import app from '../../src/app.js';
import { sequelize } from '../../src/models/index.js';

describe('Express API Foundation', () => {
  afterAll(async () => {
    await sequelize.close();
  });

  test('GET / returns API metadata', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.body.version).toBe('v1');
    expect(res.body.health).toBe('/api/v1/health');
  });

  test('GET /api/v1/health returns structured health payload', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty('service', 'cloud-bus-pass-backend');
    expect(res.body.data).toHaveProperty('checks');
    expect(res.body.data.checks).toHaveProperty('database');
  });

  test('GET /api/v1/health validates invalid query params via Joi', async () => {
    const res = await request(app).get('/api/v1/health?deep=invalid_value');
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('VALIDATION_ERROR');
  });

  test('Unknown route returns centralized 404 JSON error', async () => {
    const res = await request(app).get('/api/v1/nonexistent-endpoint');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.code).toBe('ROUTE_NOT_FOUND');
  });
});

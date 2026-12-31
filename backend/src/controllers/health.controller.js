import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { healthService } from '../services/health.service.js';

export const getHealth = asyncHandler(async (req, res) => {
  const { deep, strict } = req.query;
  const result = await healthService.getHealthStatus({ deep });
  const statusCode =
    strict && result.status !== 'ok' ? HTTP_STATUS.SERVICE_UNAVAILABLE : HTTP_STATUS.OK;

  return new ApiResponse({
    statusCode,
    message: result.status === 'ok' ? 'System healthy' : 'System degraded',
    data: result
  }).send(res);
});

import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import { HTTP_STATUS } from '../constants/index.js';
import { uploadService } from '../services/upload/upload.service.js';

export const uploadAsset = asyncHandler(async (req, res) => {
  const uploaded = await uploadService.uploadAsset(req.user, req.body, {
    correlationId: req.correlationId
  });

  return new ApiResponse({
    statusCode: HTTP_STATUS.CREATED,
    message: 'Asset uploaded to S3 successfully',
    data: uploaded
  }).send(res);
});

export const deleteAsset = asyncHandler(async (req, res) => {
  const result = await uploadService.deleteAsset(req.user, req.body.key, {
    correlationId: req.correlationId
  });

  return new ApiResponse({
    statusCode: HTTP_STATUS.OK,
    message: 'Asset deleted from S3',
    data: result
  }).send(res);
});

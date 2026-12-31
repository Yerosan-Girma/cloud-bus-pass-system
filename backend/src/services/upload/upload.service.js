import { ApiError } from '../../utils/ApiError.js';
import { HTTP_STATUS, USER_ROLES } from '../../constants/index.js';
import { s3Service } from '../../integrations/aws/s3.service.js';
import { operatorRepository } from '../../repositories/operator.repository.js';
import { busRepository } from '../../repositories/bus.repository.js';
import { auditLogRepository } from '../../repositories/auditLog.repository.js';
import { env } from '../../config/environment.js';

export class UploadService {
  async uploadAsset(user, { folder, entityId, contentType, base64Data }, actorContext = {}) {
    if (user.role === USER_ROLES.OPERATOR) {
      const ops = await operatorRepository.findForUser(user.id);
      const opIds = new Set(ops.map((o) => o.id));
      if (folder === 'buses') {
        const bus = await busRepository.findByPk(entityId);
        if (!bus || !opIds.has(bus.operatorId)) {
          throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Cannot upload image for another operator bus', {
            code: 'OPERATOR_SCOPE_FORBIDDEN'
          });
        }
      } else if (folder === 'operators' && !opIds.has(entityId)) {
        throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Cannot upload image for another operator profile', {
          code: 'OPERATOR_SCOPE_FORBIDDEN'
        });
      }
    }

    const uploaded = await s3Service.uploadValidatedImage({
      folder,
      entityId,
      contentType,
      base64Data
    });

    if (folder === 'buses') {
      const bus = await busRepository.findByPk(entityId);
      if (bus) await bus.update({ imageS3Key: uploaded.key });
    } else if (folder === 'operators') {
      const op = await operatorRepository.findByPk(entityId);
      if (op) await op.update({ logoS3Key: uploaded.key });
    }

    await auditLogRepository.record({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'S3_ASSET_UPLOADED',
      entityType: folder === 'buses' ? 'Bus' : 'BusOperator',
      entityId,
      afterState: { bucket: uploaded.bucket, key: uploaded.key, sizeBytes: uploaded.sizeBytes },
      correlationId: actorContext.correlationId
    });

    return uploaded;
  }

  async deleteAsset(user, key, actorContext = {}) {
    const result = await s3Service.deleteObject({
      bucket: env.aws.s3AssetBucket,
      key
    });

    await auditLogRepository.record({
      actorUserId: user.id,
      actorRole: user.role,
      action: 'S3_ASSET_DELETED',
      entityType: 'S3Asset',
      entityId: key,
      afterState: result,
      correlationId: actorContext.correlationId
    });

    return result;
  }
}

export const uploadService = new UploadService();

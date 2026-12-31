import {
  PutObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  DeleteObjectCommand,
  PutBucketLifecycleConfigurationCommand,
  S3Client
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { s3Client, buildAwsClientConfig } from '../../config/aws.js';
import { env } from '../../config/environment.js';
import { ApiError } from '../../utils/ApiError.js';
import { HTTP_STATUS } from '../../constants/index.js';
import { generateId } from '../../utils/generateId.js';

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_ASSET_BYTES = 4 * 1024 * 1024; // 4 MB

let cachedPresignClient = null;
function getPresignS3Client() {
  const publicEndpoint = process.env.AWS_PUBLIC_ENDPOINT_URL;
  if (!publicEndpoint || publicEndpoint === env.aws.endpointUrl) {
    return s3Client;
  }
  if (!cachedPresignClient) {
    const baseConfig = buildAwsClientConfig();
    cachedPresignClient = new S3Client({
      ...baseConfig,
      endpoint: publicEndpoint,
      forcePathStyle: true
    });
  }
  return cachedPresignClient;
}

export function validateUploadFile({ contentType, sizeBytes, allowedMimeTypes = ALLOWED_IMAGE_MIME_TYPES, maxBytes = MAX_ASSET_BYTES }) {
  if (!allowedMimeTypes.has(contentType)) {
    throw new ApiError(
      HTTP_STATUS.BAD_REQUEST,
      `Unsupported MIME type ${contentType}. Allowed: ${[...allowedMimeTypes].join(', ')}`,
      { code: 'UNSUPPORTED_FILE_TYPE' }
    );
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > maxBytes) {
    throw new ApiError(
      HTTP_STATUS.BAD_REQUEST,
      `File size exceeds limit (${Math.round(maxBytes / (1024 * 1024))} MB max)`,
      { code: 'FILE_TOO_LARGE' }
    );
  }
}

export const s3Service = {
  async headBucket(bucket = env.aws.s3TicketBucket) {
    await s3Client.send(new HeadBucketCommand({ Bucket: bucket }));
    return { bucket, accessible: true };
  },

  async putObject({ bucket = env.aws.s3TicketBucket, key, body, contentType = 'application/json', cacheControl = 'private, max-age=0, no-store' }) {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: cacheControl
      })
    );
    return { bucket, key };
  },

  async getObjectText({ bucket = env.aws.s3TicketBucket, key }) {
    const response = await s3Client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key
      })
    );
    return response.Body.transformToString();
  },

  async getObjectBuffer({ bucket = env.aws.s3TicketBucket, key }) {
    const response = await s3Client.send(
      new GetObjectCommand({
        Bucket: bucket,
        Key: key
      })
    );
    const bytes = await response.Body.transformToByteArray();
    return Buffer.from(bytes);
  },

  async uploadValidatedImage({ folder = 'general', entityId = 'asset', base64Data, contentType }) {
    const cleaned = String(base64Data || '').replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleaned, 'base64');
    validateUploadFile({ contentType, sizeBytes: buffer.length });

    const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
    const safeFolder = String(folder).replace(/[^a-zA-Z0-9/_-]/g, '');
    const safeEntity = String(entityId).replace(/[^a-zA-Z0-9_-]/g, '');
    const key = `${safeFolder}/${safeEntity}/${generateId('img')}.${ext}`;

    await this.putObject({
      bucket: env.aws.s3AssetBucket,
      key,
      body: buffer,
      contentType,
      cacheControl: 'public, max-age=86400'
    });

    const url = await this.createPresignedDownloadUrl({
      bucket: env.aws.s3AssetBucket,
      key,
      expiresIn: 3600
    });

    return {
      bucket: env.aws.s3AssetBucket,
      key,
      contentType,
      sizeBytes: buffer.length,
      url
    };
  },

  async deleteObject({ bucket = env.aws.s3TicketBucket, key }) {
    await s3Client.send(
      new DeleteObjectCommand({
        Bucket: bucket,
        Key: key
      })
    );
    return { bucket, key, deleted: true };
  },

  async createPresignedDownloadUrl({ bucket = env.aws.s3TicketBucket, key, expiresIn = 300 }) {
    const command = new GetObjectCommand({ Bucket: bucket, Key: key });
    return getSignedUrl(getPresignS3Client(), command, { expiresIn });
  },

  async configureBucketLifecycle(bucket = env.aws.s3TicketBucket, retentionDays = 365) {
    await s3Client.send(
      new PutBucketLifecycleConfigurationCommand({
        Bucket: bucket,
        LifecycleConfiguration: {
          Rules: [
            {
              ID: 'expire-old-exports-and-temp-artifacts',
              Filter: { Prefix: 'exports/' },
              Status: 'Enabled',
              Expiration: { Days: Math.min(retentionDays, 30) }
            }
          ]
        }
      })
    );
    return { bucket, lifecycleConfigured: true };
  }
};

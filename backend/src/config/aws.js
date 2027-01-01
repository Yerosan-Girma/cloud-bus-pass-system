import { S3Client } from '@aws-sdk/client-s3';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { SQSClient, GetQueueUrlCommand } from '@aws-sdk/client-sqs';
import { SNSClient } from '@aws-sdk/client-sns';
import { LambdaClient } from '@aws-sdk/client-lambda';
import { APIGatewayClient } from '@aws-sdk/client-api-gateway';
import { env } from './environment.js';

function isLocalEndpoint(url) {
  try {
    const endpoint = new URL(url);
    return ['http:', 'https:'].includes(endpoint.protocol) &&
      ['localhost', '127.0.0.1', '[::1]', 'host.docker.internal'].includes(endpoint.hostname);
  } catch {
    return false;
  }
}

export function buildAwsClientConfig() {
  const config = {
    region: env.aws.region
  };

  if (!env.isProduction) {
    if (!isLocalEndpoint(env.aws.endpointUrl)) {
      throw new Error(
        `Safety guard: non-production environment must use a local AWS endpoint, got ${env.aws.endpointUrl}`
      );
    }
    config.endpoint = env.aws.endpointUrl;
    config.credentials = {
      accessKeyId: env.aws.accessKeyId,
      secretAccessKey: env.aws.secretAccessKey
    };
  } else if (env.aws.endpointUrl && isLocalEndpoint(env.aws.endpointUrl)) {
    throw new Error('Safety guard: production cannot connect to a local AWS/LocalStack endpoint');
  }

  return config;
}

const baseConfig = buildAwsClientConfig();

export const s3Client = new S3Client({
  ...baseConfig,
  forcePathStyle: true
});

export const dynamoClient = new DynamoDBClient(baseConfig);
export const docClient = DynamoDBDocumentClient.from(dynamoClient, {
  marshallOptions: { removeUndefinedValues: true }
});

export const sqsClient = new SQSClient(baseConfig);
export const snsClient = new SNSClient(baseConfig);
export const lambdaClient = new LambdaClient(baseConfig);
export const apiGatewayClient = new APIGatewayClient(baseConfig);

export async function checkLocalStackStatus() {
  if (!env.aws.endpointUrl) {
    if (!env.isProduction) return { status: 'not_configured' };
    try {
      await Promise.all([env.aws.sqsBookingQueueName, env.aws.sqsNotificationQueueName].map(QueueName =>
        sqsClient.send(new GetQueueUrlCommand({ QueueName }), { abortSignal: AbortSignal.timeout(2500) })
      ));
      return { status: 'connected', service: 'sqs' };
    } catch {
      return { status: 'unreachable', service: 'sqs' };
    }
  }

  try {
    const response = await fetch(`${env.aws.endpointUrl}/_localstack/health`, {
      signal: AbortSignal.timeout(2500)
    });
    if (!response.ok) {
      return { status: 'unhealthy', httpStatus: response.status, endpoint: env.aws.endpointUrl };
    }
    const payload = await response.json();
    return {
      status: 'connected',
      endpoint: env.aws.endpointUrl,
      edition: payload.edition || 'community',
      version: payload.version || 'unknown',
      services: payload.services || {}
    };
  } catch (error) {
    return {
      status: 'unreachable',
      endpoint: env.aws.endpointUrl,
      error: error.message
    };
  }
}

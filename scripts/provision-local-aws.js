import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  PutPublicAccessBlockCommand,
  PutBucketCorsCommand
} from '@aws-sdk/client-s3';
import {
  DynamoDBClient,
  DescribeTableCommand,
  CreateTableCommand,
  DescribeTimeToLiveCommand,
  UpdateTimeToLiveCommand
} from '@aws-sdk/client-dynamodb';
import {
  SQSClient,
  CreateQueueCommand,
  GetQueueAttributesCommand,
  SetQueueAttributesCommand
} from '@aws-sdk/client-sqs';
import {
  SNSClient,
  CreateTopicCommand,
  ListSubscriptionsByTopicCommand,
  SubscribeCommand
} from '@aws-sdk/client-sns';
import {
  LambdaClient,
  GetFunctionCommand,
  CreateFunctionCommand,
  UpdateFunctionCodeCommand,
  ListEventSourceMappingsCommand,
  DeleteEventSourceMappingCommand
} from '@aws-sdk/client-lambda';
import {
  APIGatewayClient,
  GetRestApisCommand,
  CreateRestApiCommand,
  GetResourcesCommand,
  CreateResourceCommand,
  PutMethodCommand,
  PutIntegrationCommand,
  PutMethodResponseCommand,
  PutIntegrationResponseCommand,
  CreateDeploymentCommand
} from '@aws-sdk/client-api-gateway';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const AWS_REGION = process.env.AWS_REGION || 'us-east-1';
const AWS_ENDPOINT_URL = process.env.AWS_ENDPOINT_URL || 'http://localhost:4566';

// Safety guard: never send local provisioning commands to real AWS
if (
  !AWS_ENDPOINT_URL.includes('localhost') &&
  !AWS_ENDPOINT_URL.includes('127.0.0.1') &&
  !AWS_ENDPOINT_URL.includes('host.docker.internal')
) {
  throw new Error(`Refusing to run local provisioning against non-local endpoint: ${AWS_ENDPOINT_URL}`);
}

const awsConfig = {
  region: AWS_REGION,
  endpoint: AWS_ENDPOINT_URL,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'test',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'test'
  }
};

const s3 = new S3Client({ ...awsConfig, forcePathStyle: true });
const dynamodb = new DynamoDBClient(awsConfig);
const sqs = new SQSClient(awsConfig);
const sns = new SNSClient(awsConfig);
const lambda = new LambdaClient(awsConfig);
const apigateway = new APIGatewayClient(awsConfig);

const TICKET_BUCKET = process.env.AWS_S3_TICKET_BUCKET || 'bus-pass-tickets-local';
const ASSET_BUCKET = process.env.AWS_S3_ASSET_BUCKET || 'bus-pass-assets-local';
const DYNAMODB_TABLE = process.env.AWS_DYNAMODB_TABLE || 'bus-pass-events-local';
const BOOKING_QUEUE_NAME = process.env.AWS_SQS_QUEUE_NAME || 'bus-pass-booking-queue-local';
const BOOKING_DLQ_NAME = process.env.AWS_SQS_BOOKING_DLQ_NAME || 'bus-pass-booking-dlq-local';
const NOTIFICATION_QUEUE_NAME =
  process.env.AWS_SQS_NOTIFICATION_QUEUE_NAME || 'bus-pass-notification-queue-local';
const NOTIFICATION_DLQ_NAME =
  process.env.AWS_SQS_NOTIFICATION_DLQ_NAME || 'bus-pass-notification-dlq-local';
const SNS_TOPIC_NAME = process.env.AWS_SNS_TOPIC_NAME || 'bus-pass-notifications-local';

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZipBuffer(files) {
  const localFileRecords = [];
  const centralDirRecords = [];
  let offset = 0;

  for (const { name, content } of files) {
    const fileNameBuf = Buffer.from(name, 'utf8');
    const rawBuf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    const compressedBuf = zlib.deflateRawSync(rawBuf);
    const fileCrc = crc32(rawBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(fileCrc, 14);
    localHeader.writeUInt32LE(compressedBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(fileNameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const localEntry = Buffer.concat([localHeader, fileNameBuf, compressedBuf]);
    localFileRecords.push(localEntry);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(fileCrc, 16);
    centralHeader.writeUInt32LE(compressedBuf.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(fileNameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralDirRecords.push(Buffer.concat([centralHeader, fileNameBuf]));
    offset += localEntry.length;
  }

  const centralDir = Buffer.concat(centralDirRecords);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(files.length, 8);
  endRecord.writeUInt16LE(files.length, 10);
  endRecord.writeUInt32LE(centralDir.length, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localFileRecords, centralDir, endRecord]);
}

async function checkLocalStackHealth() {
  const res = await fetch(`${AWS_ENDPOINT_URL}/_localstack/health`);
  if (!res.ok) {
    throw new Error(`LocalStack health check failed with status ${res.status}`);
  }
  return res.json();
}

async function ensureBucket(bucketName, { isPrivate = true } = {}) {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: bucketName }));
  } catch {
    await s3.send(new CreateBucketCommand({ Bucket: bucketName }));
  }

  if (isPrivate) {
    await s3.send(
      new PutPublicAccessBlockCommand({
        Bucket: bucketName,
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          IgnorePublicAcls: true,
          BlockPublicPolicy: true,
          RestrictPublicBuckets: true
        }
      })
    );
  } else {
    await s3.send(
      new PutBucketCorsCommand({
        Bucket: bucketName,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedHeaders: ['*'],
              AllowedMethods: ['GET', 'HEAD'],
              AllowedOrigins: [process.env.FRONTEND_URL || 'http://localhost:5173'],
              MaxAgeSeconds: 3000
            }
          ]
        }
      })
    );
  }
  return `s3://${bucketName}`;
}

async function ensureDynamoTable(tableName) {
  let tableArn;
  try {
    const desc = await dynamodb.send(new DescribeTableCommand({ TableName: tableName }));
    tableArn = desc.Table.TableArn;
  } catch {
    const created = await dynamodb.send(
      new CreateTableCommand({
        TableName: tableName,
        AttributeDefinitions: [
          { AttributeName: 'pk', AttributeType: 'S' },
          { AttributeName: 'sk', AttributeType: 'S' },
          { AttributeName: 'eventType', AttributeType: 'S' },
          { AttributeName: 'occurredAt', AttributeType: 'S' }
        ],
        KeySchema: [
          { AttributeName: 'pk', KeyType: 'HASH' },
          { AttributeName: 'sk', KeyType: 'RANGE' }
        ],
        BillingMode: 'PAY_PER_REQUEST',
        GlobalSecondaryIndexes: [
          {
            IndexName: 'eventType-occurredAt-index',
            KeySchema: [
              { AttributeName: 'eventType', KeyType: 'HASH' },
              { AttributeName: 'occurredAt', KeyType: 'RANGE' }
            ],
            Projection: { ProjectionType: 'ALL' }
          }
        ]
      })
    );
    tableArn = created.TableDescription.TableArn;
  }

  try {
    const ttlDesc = await dynamodb.send(new DescribeTimeToLiveCommand({ TableName: tableName }));
    const ttlStatus = ttlDesc.TimeToLiveDescription?.TimeToLiveStatus;
    if (!['ENABLED', 'ENABLING'].includes(ttlStatus)) {
      await dynamodb.send(
        new UpdateTimeToLiveCommand({
          TableName: tableName,
          TimeToLiveSpecification: {
            Enabled: true,
            AttributeName: 'ttlEpoch'
          }
        })
      );
    }
  } catch {
    // Some older mock implementations omit TTL metadata; real AWS and current LocalStack support it
  }

  return tableArn;
}

async function ensureQueue(queueName, dlqArn = null) {
  const created = await sqs.send(new CreateQueueCommand({ QueueName: queueName }));
  const queueUrl = created.QueueUrl;
  const attrs = await sqs.send(
    new GetQueueAttributesCommand({
      QueueUrl: queueUrl,
      AttributeNames: ['QueueArn']
    })
  );
  const queueArn = attrs.Attributes.QueueArn;

  if (dlqArn) {
    await sqs.send(
      new SetQueueAttributesCommand({
        QueueUrl: queueUrl,
        Attributes: {
          RedrivePolicy: JSON.stringify({
            deadLetterTargetArn: dlqArn,
            maxReceiveCount: '3'
          }),
          VisibilityTimeout: '30'
        }
      })
    );
  }
  return { queueUrl, queueArn };
}

async function ensureSnsToSqs(topicName, queueUrl, queueArn) {
  const topicRes = await sns.send(new CreateTopicCommand({ Name: topicName }));
  const topicArn = topicRes.TopicArn;

  const policy = {
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'AllowSNSTopicSendMessage',
        Effect: 'Allow',
        Principal: { Service: 'sns.amazonaws.com' },
        Action: 'sqs:SendMessage',
        Resource: queueArn,
        Condition: {
          ArnEquals: { 'aws:SourceArn': topicArn }
        }
      }
    ]
  };

  await sqs.send(
    new SetQueueAttributesCommand({
      QueueUrl: queueUrl,
      Attributes: { Policy: JSON.stringify(policy) }
    })
  );

  const subs = await sns.send(new ListSubscriptionsByTopicCommand({ TopicArn: topicArn }));
  const existing = (subs.Subscriptions || []).find(
    (s) => s.Protocol === 'sqs' && s.Endpoint === queueArn
  );

  let subscriptionArn = existing?.SubscriptionArn;
  if (!existing) {
    const subRes = await sns.send(
      new SubscribeCommand({
        TopicArn: topicArn,
        Protocol: 'sqs',
        Endpoint: queueArn,
        Attributes: { RawMessageDelivery: 'true' }
      })
    );
    subscriptionArn = subRes.SubscriptionArn;
  }

  return { topicArn, subscriptionArn };
}

async function waitForLambdaReadyState(functionName, maxWaitMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    const res = await lambda.send(new GetFunctionCommand({ FunctionName: functionName }));
    const state = res.Configuration?.State;
    if (state && state !== 'Pending') {
      return {
        state,
        stateReason: res.Configuration?.StateReason || null,
        arn: res.Configuration?.FunctionArn
      };
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  const latest = await lambda.send(new GetFunctionCommand({ FunctionName: functionName }));
  return {
    state: latest.Configuration?.State || 'Pending',
    stateReason: latest.Configuration?.StateReason || null,
    arn: latest.Configuration?.FunctionArn
  };
}

async function ensureLambdaFunctions(bookingQueueArn) {
  const lambdaSpecs = [
    { name: 'cloud-bus-ticket-generator-local', dir: 'ticket-generator', sqsTrigger: bookingQueueArn },
    { name: 'cloud-bus-receipt-generator-local', dir: 'receipt-generator' },
    { name: 'cloud-bus-notification-worker-local', dir: 'notification-worker' },
    { name: 'cloud-bus-booking-expiration-local', dir: 'booking-expiration' },
    { name: 'cloud-bus-event-processor-local', dir: 'event-processor' }
  ];

  const results = [];

  for (const spec of lambdaSpecs) {
    const dirPath = path.join(ROOT_DIR, 'lambdas', spec.dir);
    const indexJs = fs.readFileSync(path.join(dirPath, 'index.js'));
    const pkgJson = fs.readFileSync(path.join(dirPath, 'package.json'));
    const zipBuffer = createZipBuffer([
      { name: 'index.js', content: indexJs },
      { name: 'package.json', content: pkgJson }
    ]);

    const roleArn = 'arn:aws:iam::000000000000:role/cloud-bus-lambda-local-role';

    try {
      let fnArn;
      try {
        const existing = await lambda.send(new GetFunctionCommand({ FunctionName: spec.name }));
        fnArn = existing.Configuration.FunctionArn;
        await lambda.send(
          new UpdateFunctionCodeCommand({
            FunctionName: spec.name,
            ZipFile: zipBuffer
          })
        );
      } catch {
        const created = await lambda.send(
          new CreateFunctionCommand({
            FunctionName: spec.name,
            Runtime: 'nodejs22.x',
            Role: roleArn,
            Handler: 'index.handler',
            Code: { ZipFile: zipBuffer },
            Timeout: 15,
            MemorySize: 256,
            Environment: {
              Variables: {
                AWS_ENDPOINT_URL: AWS_ENDPOINT_URL,
                AWS_S3_TICKET_BUCKET: TICKET_BUCKET,
                AWS_DYNAMODB_TABLE: DYNAMODB_TABLE
              }
            }
          })
        );
        fnArn = created.FunctionArn;
      }

      const fnState = await waitForLambdaReadyState(spec.name);

      if (spec.sqsTrigger) {
        const mappings = await lambda.send(
          new ListEventSourceMappingsCommand({
            FunctionName: spec.name,
            EventSourceArn: spec.sqsTrigger
          })
        );

        // LocalStack uses the compose worker. The lightweight local probe ZIP has no database dependencies.
        for (const mapping of mappings.EventSourceMappings || []) {
          await lambda.send(new DeleteEventSourceMappingCommand({ UUID: mapping.UUID }));
        }
      }

      results.push({
        name: spec.name,
        arn: fnArn,
        state: fnState.state,
        stateReason: fnState.stateReason,
        status: fnState.state === 'Active' ? 'provisioned' : 'fallback_local_worker'
      });
    } catch (err) {
      results.push({
        name: spec.name,
        status: 'fallback_local_worker',
        reason: err.message
      });
    }
  }

  return results;
}

async function ensureApiGateway(activeLambdaArn) {
  const apiName = 'cloud-bus-pass-api-local';
  const existingApis = await apigateway.send(new GetRestApisCommand({ limit: 50 }));
  let api = (existingApis.items || []).find((item) => item.name === apiName);
  if (!api) {
    api = await apigateway.send(
      new CreateRestApiCommand({
        name: apiName,
        description: 'Cloud Bus Pass System Local REST API Gateway (v1 Community compatible)'
      })
    );
  }

  const resources = await apigateway.send(new GetResourcesCommand({ restApiId: api.id }));
  const rootResource = resources.items.find((r) => r.path === '/');
  let healthResource = resources.items.find((r) => r.path === '/health');
  let apiResource = resources.items.find((r) => r.path === '/api');
  let v1Resource = resources.items.find((r) => r.path === '/api/v1');
  let proxyResource = resources.items.find((r) => r.path === '/api/v1/{proxy+}');

  if (!apiResource) {
    apiResource = await apigateway.send(
      new CreateResourceCommand({ restApiId: api.id, parentId: rootResource.id, pathPart: 'api' })
    );
  }
  if (!v1Resource) {
    v1Resource = await apigateway.send(
      new CreateResourceCommand({ restApiId: api.id, parentId: apiResource.id, pathPart: 'v1' })
    );
  }
  if (!proxyResource) {
    proxyResource = await apigateway.send(
      new CreateResourceCommand({ restApiId: api.id, parentId: v1Resource.id, pathPart: '{proxy+}' })
    );
  }
  try {
    await apigateway.send(
      new PutMethodCommand({
        restApiId: api.id,
        resourceId: proxyResource.id,
        httpMethod: 'ANY',
        authorizationType: 'NONE'
      })
    );
    await apigateway.send(
      new PutIntegrationCommand({
        restApiId: api.id,
        resourceId: proxyResource.id,
        httpMethod: 'ANY',
        type: 'HTTP_PROXY',
        integrationHttpMethod: 'ANY',
        uri: `${process.env.DOCKER_BACKEND_INTERNAL_URL || 'http://host.docker.internal:5000'}/api/v1/{proxy}`
      })
    );
  } catch {
    // Proxy method/integration already configured
  }

  if (!healthResource) {
    healthResource = await apigateway.send(
      new CreateResourceCommand({
        restApiId: api.id,
        parentId: rootResource.id,
        pathPart: 'health'
      })
    );
  }

  try {
    await apigateway.send(
      new PutMethodCommand({
        restApiId: api.id,
        resourceId: healthResource.id,
        httpMethod: 'GET',
        authorizationType: 'NONE'
      })
    );
  } catch {
    // Method already exists
  }

  let integrationMode = 'MOCK';
  if (activeLambdaArn) {
    integrationMode = 'AWS_PROXY';
    const lambdaUri = `arn:aws:apigateway:${AWS_REGION}:lambda:path/2015-03-31/functions/${activeLambdaArn}/invocations`;
    await apigateway.send(
      new PutIntegrationCommand({
        restApiId: api.id,
        resourceId: healthResource.id,
        httpMethod: 'GET',
        type: 'AWS_PROXY',
        integrationHttpMethod: 'POST',
        uri: lambdaUri
      })
    );
  } else {
    await apigateway.send(
      new PutIntegrationCommand({
        restApiId: api.id,
        resourceId: healthResource.id,
        httpMethod: 'GET',
        type: 'MOCK',
        requestTemplates: { 'application/json': '{"statusCode": 200}' }
      })
    );
    try {
      await apigateway.send(
        new PutMethodResponseCommand({
          restApiId: api.id,
          resourceId: healthResource.id,
          httpMethod: 'GET',
          statusCode: '200'
        })
      );
    } catch {
      // Response already exists
    }
    await apigateway.send(
      new PutIntegrationResponseCommand({
        restApiId: api.id,
        resourceId: healthResource.id,
        httpMethod: 'GET',
        statusCode: '200',
        responseTemplates: {
          'application/json': JSON.stringify({
            status: 'ok',
            source: 'apigateway-mock-fallback',
            note: 'Lambda container runtime unavailable in current LocalStack container; local worker fallback enabled'
          })
        }
      })
    );
  }

  await apigateway.send(
    new CreateDeploymentCommand({
      restApiId: api.id,
      stageName: 'v1'
    })
  );

  return {
    apiId: api.id,
    integrationMode,
    invokeUrl: `${AWS_ENDPOINT_URL}/restapis/${api.id}/v1/_user_request_/health`
  };
}

export async function provisionLocalAws() {
  const health = await checkLocalStackHealth();
  const services = health.services || {};

  const summary = {
    endpoint: AWS_ENDPOINT_URL,
    edition: health.edition || 'community',
    version: health.version || 'unknown',
    services,
    resources: {}
  };

  summary.resources.ticketBucket = await ensureBucket(TICKET_BUCKET, { isPrivate: true });
  summary.resources.assetBucket = await ensureBucket(ASSET_BUCKET, { isPrivate: false });
  summary.resources.dynamoTableArn = await ensureDynamoTable(DYNAMODB_TABLE);

  const bookingDlq = await ensureQueue(BOOKING_DLQ_NAME);
  const bookingQueue = await ensureQueue(BOOKING_QUEUE_NAME, bookingDlq.queueArn);
  const notifDlq = await ensureQueue(NOTIFICATION_DLQ_NAME);
  const notifQueue = await ensureQueue(NOTIFICATION_QUEUE_NAME, notifDlq.queueArn);

  summary.resources.sqs = { bookingDlq, bookingQueue, notifDlq, notifQueue };
  summary.resources.sns = await ensureSnsToSqs(SNS_TOPIC_NAME, notifQueue.queueUrl, notifQueue.queueArn);

  if (services.lambda === 'available' || services.lambda === 'running') {
    summary.resources.lambdas = await ensureLambdaFunctions(bookingQueue.queueArn);
  } else {
    summary.resources.lambdas = [
      { status: 'unavailable_use_local_worker', serviceState: services.lambda || 'missing' }
    ];
  }

  const eventProcessor = Array.isArray(summary.resources.lambdas)
    ? summary.resources.lambdas.find(
        (l) => l.name === 'cloud-bus-event-processor-local' && l.state === 'Active'
      )
    : null;

  if (services.apigateway === 'available' || services.apigateway === 'running') {
    summary.resources.apiGateway = await ensureApiGateway(eventProcessor?.arn || null);
  } else {
    summary.resources.apiGateway = {
      status: 'unavailable',
      serviceState: services.apigateway || 'missing'
    };
  }

  return summary;
}

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectExecution) {
  provisionLocalAws()
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
    })
    .catch((err) => {
      console.error('[provision-local-aws] Failed:', err.message);
      process.exit(1);
    });
}

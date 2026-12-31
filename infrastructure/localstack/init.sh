#!/usr/bin/env bash
set -euo pipefail

# Idempotent LocalStack AWS initialization script (Linux/WSL2)
# Uses AWS CLI profile/endpoint targeting http://localhost:4566 (never real AWS).

ENDPOINT_URL="${AWS_ENDPOINT_URL:-http://localhost:4566}"
REGION="${AWS_REGION:-us-east-1}"
PROFILE_ARGS=()

if aws configure list --profile localstack >/dev/null 2>&1; then
  PROFILE_ARGS=(--profile localstack)
else
  export AWS_ACCESS_KEY_ID="${AWS_ACCESS_KEY_ID:-test}"
  export AWS_SECRET_ACCESS_KEY="${AWS_SECRET_ACCESS_KEY:-test}"
fi

awslocal_cmd() {
  aws "${PROFILE_ARGS[@]}" --endpoint-url "$ENDPOINT_URL" --region "$REGION" "$@"
}

echo "[localstack-init] Checking LocalStack health at $ENDPOINT_URL..."
curl -fsS "$ENDPOINT_URL/_localstack/health" >/dev/null

TICKET_BUCKET="${AWS_S3_TICKET_BUCKET:-bus-pass-tickets-local}"
ASSET_BUCKET="${AWS_S3_ASSET_BUCKET:-bus-pass-assets-local}"
DDB_TABLE="${AWS_DYNAMODB_TABLE:-bus-pass-events-local}"
BOOKING_QUEUE="${AWS_SQS_QUEUE_NAME:-bus-pass-booking-queue-local}"
BOOKING_DLQ="${AWS_SQS_BOOKING_DLQ_NAME:-bus-pass-booking-dlq-local}"
NOTIF_QUEUE="${AWS_SQS_NOTIFICATION_QUEUE_NAME:-bus-pass-notification-queue-local}"
NOTIF_DLQ="${AWS_SQS_NOTIFICATION_DLQ_NAME:-bus-pass-notification-dlq-local}"
SNS_TOPIC="${AWS_SNS_TOPIC_NAME:-bus-pass-notifications-local}"

# 1. S3 Buckets
for bucket in "$TICKET_BUCKET" "$ASSET_BUCKET"; do
  if ! awslocal_cmd s3api head-bucket --bucket "$bucket" >/dev/null 2>&1; then
    awslocal_cmd s3api create-bucket --bucket "$bucket" >/dev/null
    echo "[localstack-init] Created S3 bucket: $bucket"
  else
    echo "[localstack-init] S3 bucket exists: $bucket"
  fi
done

awslocal_cmd s3api put-public-access-block \
  --bucket "$TICKET_BUCKET" \
  --public-access-block-configuration "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"

# 2. DynamoDB Table
if ! awslocal_cmd dynamodb describe-table --table-name "$DDB_TABLE" >/dev/null 2>&1; then
  awslocal_cmd dynamodb create-table \
    --table-name "$DDB_TABLE" \
    --attribute-definitions \
      AttributeName=pk,AttributeType=S \
      AttributeName=sk,AttributeType=S \
      AttributeName=eventType,AttributeType=S \
      AttributeName=occurredAt,AttributeType=S \
    --key-schema AttributeName=pk,KeyType=HASH AttributeName=sk,KeyType=RANGE \
    --billing-mode PAY_PER_REQUEST \
    --global-secondary-indexes '[
      {
        "IndexName": "eventType-occurredAt-index",
        "KeySchema": [
          {"AttributeName": "eventType", "KeyType": "HASH"},
          {"AttributeName": "occurredAt", "KeyType": "RANGE"}
        ],
        "Projection": {"ProjectionType": "ALL"}
      }
    ]' >/dev/null
  echo "[localstack-init] Created DynamoDB table: $DDB_TABLE"
else
  echo "[localstack-init] DynamoDB table exists: $DDB_TABLE"
fi

# 3. SQS DLQs and Queues
BOOKING_DLQ_URL=$(awslocal_cmd sqs create-queue --queue-name "$BOOKING_DLQ" --query 'QueueUrl' --output text)
BOOKING_DLQ_ARN=$(awslocal_cmd sqs get-queue-attributes --queue-url "$BOOKING_DLQ_URL" --attribute-names QueueArn --query 'Attributes.QueueArn' --output text)

NOTIF_DLQ_URL=$(awslocal_cmd sqs create-queue --queue-name "$NOTIF_DLQ" --query 'QueueUrl' --output text)
NOTIF_DLQ_ARN=$(awslocal_cmd sqs get-queue-attributes --queue-url "$NOTIF_DLQ_URL" --attribute-names QueueArn --query 'Attributes.QueueArn' --output text)

BOOKING_REDRIVE="{\"deadLetterTargetArn\":\"$BOOKING_DLQ_ARN\",\"maxReceiveCount\":\"3\"}"
NOTIF_REDRIVE="{\"deadLetterTargetArn\":\"$NOTIF_DLQ_ARN\",\"maxReceiveCount\":\"3\"}"

BOOKING_QUEUE_URL=$(awslocal_cmd sqs create-queue --queue-name "$BOOKING_QUEUE" --attributes "RedrivePolicy=$(printf '%s' "$BOOKING_REDRIVE" | sed 's/"/\\"/g')" --query 'QueueUrl' --output text 2>/dev/null || awslocal_cmd sqs create-queue --queue-name "$BOOKING_QUEUE" --query 'QueueUrl' --output text)
NOTIF_QUEUE_URL=$(awslocal_cmd sqs create-queue --queue-name "$NOTIF_QUEUE" --query 'QueueUrl' --output text)
NOTIF_QUEUE_ARN=$(awslocal_cmd sqs get-queue-attributes --queue-url "$NOTIF_QUEUE_URL" --attribute-names QueueArn --query 'Attributes.QueueArn' --output text)

echo "[localstack-init] SQS queues ready: $BOOKING_QUEUE_URL , $NOTIF_QUEUE_URL"

# 4. SNS Topic & SNS -> SQS Subscription
TOPIC_ARN=$(awslocal_cmd sns create-topic --name "$SNS_TOPIC" --query 'TopicArn' --output text)
awslocal_cmd sns subscribe --topic-arn "$TOPIC_ARN" --protocol sqs --notification-endpoint "$NOTIF_QUEUE_ARN" >/dev/null
echo "[localstack-init] SNS topic & SQS subscription ready: $TOPIC_ARN -> $NOTIF_QUEUE_ARN"

echo "[localstack-init] Note: Run 'node scripts/provision-local-aws.js' for Lambda packaging, API Gateway REST v1 setup, and capability probing."

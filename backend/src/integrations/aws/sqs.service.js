import {
  GetQueueUrlCommand,
  SendMessageCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
  GetQueueAttributesCommand
} from '@aws-sdk/client-sqs';
import { sqsClient } from '../../config/aws.js';
import { env } from '../../config/environment.js';

export const sqsService = {
  async getQueueUrl(queueName = env.aws.sqsBookingQueueName) {
    const res = await sqsClient.send(new GetQueueUrlCommand({ QueueName: queueName }));
    return res.QueueUrl;
  },

  async getQueueMetrics(queueName) {
    const queueUrl = await this.getQueueUrl(queueName);
    const res = await sqsClient.send(
      new GetQueueAttributesCommand({
        QueueUrl: queueUrl,
        AttributeNames: [
          'ApproximateNumberOfMessages',
          'ApproximateNumberOfMessagesNotVisible',
          'ApproximateNumberOfMessagesDelayed',
          'QueueArn'
        ]
      })
    );
    return {
      queueName,
      queueUrl,
      queueArn: res.Attributes?.QueueArn || null,
      visibleMessages: Number(res.Attributes?.ApproximateNumberOfMessages || 0),
      inFlightMessages: Number(res.Attributes?.ApproximateNumberOfMessagesNotVisible || 0),
      delayedMessages: Number(res.Attributes?.ApproximateNumberOfMessagesDelayed || 0)
    };
  },

  async sendMessage({ queueUrl, queueName = env.aws.sqsBookingQueueName, payload, messageAttributes = {} }) {
    const resolvedUrl = queueUrl || (await this.getQueueUrl(queueName));
    const res = await sqsClient.send(
      new SendMessageCommand({
        QueueUrl: resolvedUrl,
        MessageBody: typeof payload === 'string' ? payload : JSON.stringify(payload),
        MessageAttributes: messageAttributes
      })
    );
    return { messageId: res.MessageId, queueUrl: resolvedUrl };
  },

  async receiveMessages({ queueUrl, queueName = env.aws.sqsBookingQueueName, maxNumberOfMessages = 5, waitTimeSeconds = 2 }) {
    const resolvedUrl = queueUrl || (await this.getQueueUrl(queueName));
    const res = await sqsClient.send(
      new ReceiveMessageCommand({
        QueueUrl: resolvedUrl,
        MaxNumberOfMessages: maxNumberOfMessages,
        WaitTimeSeconds: waitTimeSeconds
      })
    );
    return res.Messages || [];
  },

  async deleteMessage({ queueUrl, receiptHandle }) {
    await sqsClient.send(
      new DeleteMessageCommand({
        QueueUrl: queueUrl,
        ReceiptHandle: receiptHandle
      })
    );
  }
};

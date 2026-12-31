import { CreateTopicCommand, PublishCommand, ListSubscriptionsByTopicCommand } from '@aws-sdk/client-sns';
import { snsClient } from '../../config/aws.js';
import { env } from '../../config/environment.js';

export const snsService = {
  async ensureTopic(topicName = env.aws.snsTopicName) {
    const res = await snsClient.send(new CreateTopicCommand({ Name: topicName }));
    return res.TopicArn;
  },

  async listSubscriptions(topicArn) {
    const res = await snsClient.send(new ListSubscriptionsByTopicCommand({ TopicArn: topicArn }));
    return res.Subscriptions || [];
  },

  async publishNotification({ topicArn, topicName = env.aws.snsTopicName, subject = 'Bus Pass Notification', message }) {
    const resolvedArn = topicArn || (await this.ensureTopic(topicName));
    const res = await snsClient.send(
      new PublishCommand({
        TopicArn: resolvedArn,
        Subject: subject,
        Message: typeof message === 'string' ? message : JSON.stringify(message)
      })
    );
    return { messageId: res.MessageId, topicArn: resolvedArn };
  }
};

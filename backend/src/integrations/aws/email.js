import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { buildAwsClientConfig } from '../../config/aws.js';
import { env } from '../../config/environment.js';
import { ApiError } from '../../utils/ApiError.js';

const client = new SESClient(buildAwsClientConfig());
export const emailEnabled = () => !env.isTest && process.env.EMAIL_PROVIDER === 'ses' && Boolean(process.env.SES_FROM_EMAIL);

export async function sendEmail(to, subject, text) {
  if (!emailEnabled()) throw new ApiError(503, 'Email delivery is currently unavailable');
  try {
    const result = await client.send(new SendEmailCommand({
      Source: process.env.SES_FROM_EMAIL,
      Destination: { ToAddresses: [to] },
      Message: {
        Subject: { Data: subject, Charset: 'UTF-8' },
        Body: { Text: { Data: text, Charset: 'UTF-8' } }
      }
    }));
    return result.MessageId;
  } catch {
    throw new ApiError(503, 'Email delivery failed. Try again later.');
  }
}

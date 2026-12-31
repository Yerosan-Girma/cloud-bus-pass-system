export const handler = async (event) => {
  // Supports both API Gateway proxy events (/health) and direct Lambda invocations
  const isApiGateway = Boolean(event?.httpMethod || event?.requestContext);
  const payload = {
    status: 'ok',
    service: 'cloud-bus-pass-event-processor',
    runtime: 'nodejs22.x',
    timestamp: new Date().toISOString(),
    path: event?.path || null
  };

  if (isApiGateway) {
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    };
  }

  return {
    statusCode: 200,
    body: JSON.stringify(payload)
  };
};

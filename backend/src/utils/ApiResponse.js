export class ApiResponse {
  constructor({ statusCode = 200, message = 'Success', data = null, meta = null }) {
    this.statusCode = statusCode;
    this.success = statusCode >= 200 && statusCode < 400;
    this.message = message;
    this.data = data;
    if (meta) {
      this.meta = meta;
    }
    this.timestamp = new Date().toISOString();
  }

  send(res) {
    const body = {
      success: this.success,
      message: this.message,
      data: this.data,
      timestamp: this.timestamp
    };
    if (this.meta) {
      body.meta = this.meta;
    }
    return res.status(this.statusCode).json(body);
  }
}

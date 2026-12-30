export class AppError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function errorResponse(c, status, code, message, details = undefined) {
  const body = { error: { code, message } };
  if (details !== undefined) {
    body.error.details = details;
  }
  return c.json(body, status);
}

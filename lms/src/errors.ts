export class LmsError extends Error {
  code: string;
  status: number;
  details?: unknown;

  constructor(code: string, message: string, status = 422, details?: unknown) {
    super(message);
    this.name = "LmsError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function validationError(message: string, details?: unknown): LmsError {
  return new LmsError("VALIDATION_ERROR", message, 400, details);
}

export function unprocessable(message: string, details?: unknown): LmsError {
  return new LmsError("UNPROCESSABLE", message, 422, details);
}

export function notFound(message: string): LmsError {
  return new LmsError("NOT_FOUND", message, 404);
}

export function conflict(message: string): LmsError {
  return new LmsError("CONFLICT", message, 409);
}

export function unauthorized(message = "API key tidak valid."): LmsError {
  return new LmsError("UNAUTHORIZED", message, 401);
}

export class HttpError extends Error {
  statusCode: number;
  errors?: unknown;
  code?: string;
  currentAgent?: { id: string; name: string; email: string } | null;

  constructor(
    message: string,
    statusCode = 400,
    errors?: unknown,
    extras?: {
      code?: string;
      currentAgent?: { id: string; name: string; email: string } | null;
    }
  ) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.code = extras?.code;
    this.currentAgent = extras?.currentAgent;
  }
}

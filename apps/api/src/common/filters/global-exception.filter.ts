import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import { redact, redactString } from '../logging/redact';
import { safeRequestPath } from '../middleware/request-logger.middleware';

const httpErrorCodes: Partial<Record<number, string>> = {
  401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'RECORD_NOT_FOUND',
  409: 'CONFLICT', 413: 'FILE_UPLOAD_REJECTED', 415: 'FILE_UPLOAD_REJECTED',
  422: 'VALIDATION_FAILED', 503: 'SERVICE_UNAVAILABLE',
};

function infrastructureError(exception: unknown) {
  const prismaCode = exception instanceof Prisma.PrismaClientKnownRequestError ? exception.code
    : exception instanceof Prisma.PrismaClientInitializationError ? exception.errorCode : undefined;
  switch (prismaCode) {
    case 'P2002': return { status: 409, code: 'DUPLICATE_RECORD', message: 'A record with these details already exists.' };
    case 'P2025': return { status: 404, code: 'RECORD_NOT_FOUND', message: 'The record could not be found.' };
    case 'P2003':
    case 'P2034': return { status: 409, code: 'CONFLICT', message: 'This operation conflicts with the current records.' };
    case 'P1000':
    case 'P1001':
    case 'P1002':
    case 'P1003':
    case 'P1008':
    case 'P1017':
    case 'P2024':
      return { status: 503, code: 'DATABASE_UNAVAILABLE', message: 'The clinic database is temporarily unavailable.' };
  }
  if (exception instanceof Error && (exception as { type?: string }).type === 'entity.too.large') {
    return { status: 413, code: 'FILE_UPLOAD_REJECTED', message: 'The upload exceeds the allowed size.' };
  }
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(private readonly httpAdapterHost: HttpAdapterHost) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest();
    const response = ctx.getResponse();

    const infrastructure = infrastructureError(exception);
    const status = infrastructure?.status ?? (
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR);

    // Authentication and validation failures are expected HTTP responses, not
    // unhandled server faults. Reserve stack traces for actual server errors.
    //
    // The exception is redacted before it is logged: driver errors and thrown
    // config objects can carry connection strings, request bodies, or headers.
    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      const production = process.env.NODE_ENV === 'production';
      console.error('Unhandled exception:', production
        ? {
            name: exception instanceof Error ? exception.name : 'UnknownError',
            statusCode: status,
            path: safeRequestPath(request),
          }
        : redact(exception));
    }

    const message = infrastructure?.message ?? (
      exception instanceof HttpException && status < HttpStatus.INTERNAL_SERVER_ERROR
        // Do not reflect a credential embedded in an application-generated
        // HttpException back to a client. This also keeps the response safe if
        // a downstream library puts a connection string in its message.
        ? redactString(exception.message)
        : 'Internal server error');
    const payload = exception instanceof HttpException ? exception.getResponse() : undefined;
    const validation = payload && typeof payload === 'object' && 'message' in payload ? payload.message : undefined;
    const details = status < 500 && Array.isArray(validation)
      ? validation.filter((item): item is string => typeof item === 'string').map(redactString)
      : undefined;
    const fieldErrors = status === 400 && payload && typeof payload === 'object' && 'fieldErrors' in payload && payload.fieldErrors && typeof payload.fieldErrors === 'object'
      ? Object.fromEntries(Object.entries(payload.fieldErrors).filter(([, messages]) => Array.isArray(messages)).map(([field, messages]) => [field, (messages as unknown[]).filter((message): message is string => typeof message === 'string').map(redactString)]))
      : undefined;

    // Preserve the structured error code from `cause` (e.g. EMAIL_NOT_VERIFIED,
    // ACCOUNT_DISABLED) so clients can distinguish error types without parsing
    // human-readable messages.
    const causeCode =
      exception instanceof Error && exception.cause && typeof exception.cause === 'object'
        ? (exception.cause as { code?: string }).code
        : undefined;

    const errorResponse = {
      success: false,
      statusCode: status,
      code: infrastructure?.code ?? causeCode ?? httpErrorCodes[status] ?? (status >= 500 ? 'SERVER_ERROR' : 'REQUEST_FAILED'),
      message,
      ...(details?.length ? { details } : {}),
      ...(fieldErrors ? { fieldErrors } : {}),
      timestamp: new Date().toISOString(),
      path: safeRequestPath(request),
    };

    response.status(status).json(errorResponse);
  }
}

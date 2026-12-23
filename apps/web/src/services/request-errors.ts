type ErrorResponse = {
  status?: number;
  data?: { code?: string; message?: string | string[]; details?: string[] };
};

export class RequestError extends Error {
  constructor(public readonly code: 'SESSION_EXPIRED' | 'FILE_UPLOAD_REJECTED' | 'VALIDATION_FAILED', message: string) {
    super(message);
  }
}

export function describeRequestError(error: unknown, fallback = 'The request could not be completed.') {
  const failure = error as { response?: ErrorResponse; code?: string } | null;
  const response = failure?.response;
  const code = response?.data?.code ?? failure?.code;
  const status = response?.status;
  const content = response?.data?.details?.length ? response.data.details : response?.data?.message;
  const detail = Array.isArray(content) ? content.join(' ') : typeof content === 'string' ? content : undefined;
  const withNextStep = (message: string, nextStep: string, retryable = false) => ({
    message: `${message} ${nextStep}`, retryable,
  });

  switch (code) {
    case 'SESSION_EXPIRED':
      return { message: 'Your session expired. Sign in again to return to this page.', retryable: false };
    case 'TEMPORARY_ACCESS_EXPIRED':
    case 'TEMPORARY_ACCOUNT_EXPIRED':
      return { message: 'Your temporary access expired. Ask clinic administration for a new invitation or access ticket.', retryable: false };
    case 'VALIDATION_FAILED':
      if (error instanceof RequestError) return { message: error.message, retryable: false };
      break;
    case 'PERMISSION_DENIED':
      return withNextStep('You don’t have permission to perform this action.', 'Contact your clinic administrator if you need access.');
    case 'DUPLICATE_RECORD':
      return withNextStep(detail || 'A matching record already exists.', 'Find the existing record before creating another.');
    case 'INVALID_STATE_TRANSITION':
      return withNextStep(detail || 'This action isn’t available in the current status.', 'Refresh the record and check which actions are available.');
    case 'DATABASE_UNAVAILABLE':
      return withNextStep('The clinic database is temporarily unavailable.', 'Try again in a moment. If you were saving, check the record before submitting again.', true);
    case 'FILE_UPLOAD_REJECTED':
      return withNextStep(detail || (error instanceof RequestError ? error.message : 'The file was rejected.'), 'Choose a valid PDF, JPEG, or PNG up to 5 MB and try again.');
    case 'ERR_NETWORK':
    case 'ECONNABORTED':
    case 'ETIMEDOUT':
      return withNextStep('The clinic server could not be reached.', 'Check your connection and try again.', true);
  }

  if (status === 403) {
    if (detail && detail !== 'Forbidden' && code !== 'ACCOUNT_DISABLED') return { message: detail, retryable: false };
    return withNextStep(detail || 'Access denied.', 'Contact your clinic administrator if you need access.');
  }
  if (status === 404) {
    return withNextStep(detail && detail !== 'Not Found' ? detail : 'The record could not be found.', 'Return to the list and look for an updated record.');
  }
  if (status === 409) {
    return withNextStep(detail || 'This action conflicts with the current record.', 'Refresh the record and review it before trying again.');
  }
  if (status === 413 || status === 415) {
    return withNextStep('The upload was rejected.', 'Choose a valid PDF, JPEG, or PNG up to 5 MB and try again.');
  }
  if (status === 503) {
    return withNextStep('The clinic service is temporarily unavailable.', 'Try again in a moment.', true);
  }
  if (status && status < 500 && detail) return { message: detail, retryable: false };
  return { message: fallback, retryable: true };
}

export function requestErrorMessage(error: unknown, fallback?: string) {
  return describeRequestError(error, fallback).message;
}

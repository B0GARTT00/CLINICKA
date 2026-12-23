import { describe, expect, it } from 'vitest';
import { describeRequestError, RequestError } from './request-errors';

describe('contextual request feedback', () => {
  it.each([
    [403, 'PERMISSION_DENIED', 'administrator', false],
    [404, 'RECORD_NOT_FOUND', 'Return to the list', false],
    [409, 'CONFLICT', 'Refresh the record', false],
    [422, 'INVALID_STATE_TRANSITION', 'check which actions are available', false],
    [409, 'DUPLICATE_RECORD', 'Find the existing record', false],
    [503, 'DATABASE_UNAVAILABLE', 'database is temporarily unavailable', true],
    [413, 'FILE_UPLOAD_REJECTED', 'PDF, JPEG, or PNG', false],
  ])('includes a next step for %s %s', (status, code, nextStep, retryable) => {
    const feedback = describeRequestError({ response: { status, data: { code } } });
    expect(feedback.message).toContain(nextStep);
    expect(feedback.retryable).toBe(retryable);
  });

  it('preserves field-level validation and tells an expired user how to continue', () => {
    expect(describeRequestError({ response: { status: 400, data: { details: ['Name is required.'] } } }).message).toBe('Name is required.');
    expect(describeRequestError(new RequestError('SESSION_EXPIRED', '')).message).toContain('Sign in again');
  });
});

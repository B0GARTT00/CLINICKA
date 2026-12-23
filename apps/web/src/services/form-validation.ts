import { RequestError } from './request-errors';

export function dateRangeError(start: string, end: string, strict = true) {
  if (!start || !end) return undefined;
  const from = Date.parse(start);
  const to = Date.parse(end);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 'Enter valid dates.';
  if (strict ? to <= from : to < from) return strict ? 'End must be after the start.' : 'End cannot be before the start.';
}

export function clinicToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

export function requireValid(message: string | undefined) {
  if (message) throw new RequestError('VALIDATION_FAILED', message);
}

export function fieldError(error: unknown, name: string): string | undefined {
  const fields = (error as { response?: { data?: { fieldErrors?: Record<string, string[]> } } } | null)?.response?.data?.fieldErrors;
  return fields && Array.isArray(fields[name]) ? fields[name].join(' ') : undefined;
}

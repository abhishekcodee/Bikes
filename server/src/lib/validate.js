import { z } from 'zod';
import { badRequest } from './errors.js';

// Strip ASCII control characters (except newline/tab) and trim surrounding whitespace.
const clean = (s) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
export const text = (min, max) => z.string().transform(clean).pipe(z.string().min(min).max(max));
export const optionalText = (max) =>
  z.string().nullish().transform((v) => (v == null ? null : clean(v) || null)).pipe(z.string().max(max).nullable());

export const email = z.string().transform((s) => clean(s).toLowerCase()).pipe(z.email('Enter a valid email address.').max(254));
export const mobile = z.string().transform((s) => clean(s).replace(/[\s-]/g, '')).pipe(
  z.string().regex(/^(\+91)?[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number.'),
).transform((s) => s.replace(/^\+91/, ''));
export const pinCode = z.string().transform(clean).pipe(z.string().regex(/^[1-9]\d{5}$/, 'PIN code must be 6 digits.'));
export const password = z.string()
  .min(10, 'Password must be at least 10 characters.')
  .max(128)
  .regex(/[a-z]/, 'Password needs a lowercase letter.')
  .regex(/[A-Z]/, 'Password needs an uppercase letter.')
  .regex(/\d/, 'Password needs a number.');
export const otp = z.string().regex(/^\d{6}$/, 'Code must be 6 digits.');

/** Plain-language messages for zod's generic ones; custom messages written in schemas are kept as they are. */
function friendly(issue) {
  const generic = /^(Invalid input|Too (small|big)|Invalid (option|string|number|date|uuid|UUID))/.test(issue.message);
  if (!generic) return issue.message;
  if (issue.code === 'invalid_type' && issue.input === undefined) return 'Required.';
  if (issue.code === 'too_small') {
    if (issue.origin === 'string') return Number(issue.minimum) <= 1 ? 'Required.' : `Use at least ${issue.minimum} characters.`;
    if (issue.origin === 'array') return `Add at least ${issue.minimum}.`;
    return `Must be at least ${Number(issue.minimum).toLocaleString('en-IN')}.`;
  }
  if (issue.code === 'too_big') {
    if (issue.origin === 'string') return `Use at most ${issue.maximum} characters.`;
    if (issue.origin === 'array') return `At most ${issue.maximum} allowed.`;
    return `Must be at most ${Number(issue.maximum).toLocaleString('en-IN')}.`;
  }
  if (issue.code === 'invalid_value') return 'Choose one of the options.';
  if (issue.code === 'invalid_type') return issue.expected === 'number' ? 'Enter a number.' : 'Invalid value.';
  return 'Invalid value.';
}

export function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) {
    const fields = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join('.') || '_';
      if (!fields[key]) fields[key] = friendly(issue);
    }
    throw badRequest('Please correct the highlighted fields.', fields);
  }
  return result.data;
}

export { z };

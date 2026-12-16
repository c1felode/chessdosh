import { z } from 'zod';

const username = z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/);
const password = z.string().min(1).max(72).refine((value) => Buffer.byteLength(value) <= 72 && !value.includes('\0'));

export const loginInput = z.strictObject({ username, password });

export const registerInput = loginInput.extend({
  password: password.refine((value) => [...value].length >= 8),
  name: z.string().trim().min(1).max(60).refine((value) => !/\p{Cc}/u.test(value)),
  role: z.enum(['STUDENT', 'TEACHER']).default('STUDENT'),
  lang: z.enum(['ru', 'uz', 'en']).default('ru'),
});


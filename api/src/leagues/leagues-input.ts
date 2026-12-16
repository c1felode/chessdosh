import { z } from 'zod';

export const createLeagueInput = z.strictObject({
  name: z.string().trim().min(1).max(80).refine((value) => !/\p{Cc}/u.test(value)),
  kind: z.enum(['MONTHLY_CLASS', 'WEEKLY']),
  classId: z.string().trim().min(1).max(64).optional(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
}).refine((value) => Date.parse(value.endsAt) > Date.parse(value.startsAt), {
  message: 'End date must be after start date.',
  path: ['endsAt'],
});

import { z } from 'zod';

export const createTournamentInput = z.strictObject({
  name: z.string().trim().min(1).max(80).refine((value) => !/\p{Cc}/u.test(value)),
  classId: z.string().trim().min(1).max(64),
  base: z.number().int().min(60).max(3600),
  inc: z.number().int().min(0).max(60),
  format: z.enum(['ROUND_ROBIN', 'SWISS', 'ARENA']).optional(),
});

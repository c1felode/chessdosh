import { z } from 'zod';

export const createTournamentInput = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1, 'Tournament name is required.')
    .max(80, 'Tournament name must be 80 characters or fewer.')
    .refine((value) => !/\p{Cc}/u.test(value), 'Tournament name contains invalid characters.'),
  classId: z.string().trim().min(1).max(64).nullable().optional(),
  base: z
    .number()
    .int()
    .min(60, 'Base time must be at least 1 minute (60 seconds).')
    .max(3600, 'Base time must be 60 minutes (3600 seconds) or less.'),
  inc: z
    .number()
    .int()
    .min(0, 'Increment cannot be negative.')
    .max(60, 'Increment must be 60 seconds or less.'),
  format: z.enum(['ROUND_ROBIN', 'SWISS', 'ARENA']).optional(),
  category: z.enum(['BULLET', 'BLITZ', 'RAPID', 'CLASSICAL']).optional(),
  maxParticipants: z.number().int().min(2).max(128).optional(),
  bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]).optional(),
});
import { z } from 'zod';

export const coachExplainInput = z.strictObject({
  gameId: z.uuid(),
  fen: z.string().trim().min(20).max(100),
  played: z.string().trim().min(2).max(10),
  best: z.string().trim().min(2).max(10),
  evalBefore: z.number().min(-100).max(100),
  evalAfter: z.number().min(-100).max(100),
  lang: z.enum(['ru', 'uz', 'en']),
  rating: z.number().int().min(100).max(3000).optional(),
});

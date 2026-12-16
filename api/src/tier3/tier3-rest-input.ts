import { z } from 'zod';

export const telegramLinkInput = z.strictObject({
  chatId: z.string().trim().min(1).max(64),
  username: z.string().trim().max(64).optional(),
});

export const telegramVerifyInput = z.strictObject({
  code: z.string().trim().regex(/^[A-Z0-9]{12}$/),
});

export const boardScanInput = z.strictObject({
  fen: z.string().trim().min(20).max(100).optional(),
  imageProvided: z.boolean(),
  imageBase64: z.string().max(7_000_000).optional(),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
}).refine((value) => value.fen || value.imageProvided, {
  message: 'Provide a FEN or image.',
});

export const schoolInput = z.strictObject({
  name: z.string().trim().min(1).max(100).refine((value) => !/\p{Cc}/u.test(value)),
  city: z.string().trim().max(100).optional(),
});

export const interSchoolInput = z.strictObject({
  name: z.string().trim().min(1).max(100).refine((value) => !/\p{Cc}/u.test(value)),
  schoolIds: z.array(z.string().trim().min(1).max(64)).min(2).max(64),
  startsAt: z.iso.datetime(),
});

export const interSchoolMatchInput = z.strictObject({
  matchId: z.string().trim().min(1).max(64),
  schoolAId: z.string().trim().min(1).max(64),
  schoolBId: z.string().trim().min(1).max(64),
}).refine((value) => value.schoolAId !== value.schoolBId, {
  message: 'A school cannot play itself.',
});

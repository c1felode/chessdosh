import { z } from 'zod';

export const friendRequestInput = z.strictObject({
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,24}$/),
});

export const friendAcceptInput = z.strictObject({
  userId: z.string().trim().min(1).max(64),
});

export const quickChatInput = z.strictObject({
  gameId: z.uuid(),
  phraseId: z.enum(['gg', 'good-game', 'play-again', 'smile']),
});

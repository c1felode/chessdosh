import { z } from 'zod';

export const fairPlayReportInput = z.strictObject({
  gameId: z.uuid(),
  stats: z.strictObject({
    accuracy: z.number().min(0).max(100).optional(),
    timingUniformity: z.number().min(0).max(100).optional(),
    tabSwitches: z.number().int().min(0).max(10000).optional(),
  }).refine((stats) => Object.keys(stats).length > 0),
});

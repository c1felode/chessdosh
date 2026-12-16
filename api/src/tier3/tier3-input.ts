import { z } from 'zod';

export const homeworkInput = z.strictObject({
  classId: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(100).refine((value) => !/\p{Cc}/u.test(value)),
  puzzleIds: z.array(z.string().trim().min(1).max(64)).max(100).default([]),
  lessonIds: z.array(z.string().trim().min(1).max(64)).max(100).default([]),
  dueAt: z.iso.datetime(),
});

export const homeworkProgressInput = z.strictObject({
  completedId: z.string().trim().min(1).max(64),
});

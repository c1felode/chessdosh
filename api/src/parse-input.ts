import { BadRequestException } from '@nestjs/common';
import type { z } from 'zod';

export function parseInput<S extends z.ZodType>(schema: S, body: unknown, message: string): z.output<S> {
  const result = schema.safeParse(body);
  if (!result.success) {
    const fields = [...new Set(result.error.issues.map((issue) => String(issue.path[0] ?? 'body')))];
    throw new BadRequestException({ message, fields });
  }
  return result.data;
}

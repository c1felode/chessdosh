import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

const gameId = z.uuid();
const square = z.string().regex(/^[a-h][1-8]$/);

export const roomInput = z.strictObject({ gameId });
export const moveInput = roomInput.extend({
  from: square,
  to: square,
  promotion: z.enum(['q', 'r', 'b', 'n']).optional(),
});

export const controlInput = z.strictObject({ base: z.number().int(), inc: z.number().int() });
export type MoveInput = z.output<typeof moveInput>;

const controls = {
  '60+0': 'BULLET',
  '120+1': 'BULLET',
  '180+0': 'BLITZ',
  '180+2': 'BLITZ',
  '300+0': 'BLITZ',
  '600+0': 'RAPID',
  '900+10': 'RAPID',
  '1800+0': 'CLASSICAL',
} as const;

export interface TimeControl {
  base: number;
  inc: number;
  category: (typeof controls)[keyof typeof controls];
}

export function timeControl(base: number, inc: number): TimeControl {
  const key = `${base}+${inc}`;
  if (!Object.hasOwn(controls, key)) {
    throw new BadRequestException('Unsupported time control. Base and increment must be in seconds.');
  }
  return { base, inc, category: controls[key as keyof typeof controls] };
}

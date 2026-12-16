import { randomBytes } from 'node:crypto';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const inviteCodePattern = /^CD-[A-HJ-NP-Z2-9]{8}$/;

export function createInviteCode(): string {
  const characters = Array.from(randomBytes(8), (byte) => alphabet[byte % alphabet.length]);
  return `CD-${characters.join('')}`;
}

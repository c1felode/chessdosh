export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";

export type TournamentFormat = "ROUND_ROBIN" | "SWISS" | "ARENA";
export type TournamentStatus = "OPEN" | "RUNNING" | "FINISHED";
export type GameMode = "BULLET" | "BLITZ" | "RAPID" | "CLASSICAL";

export const GAMEMODE_PRESETS: Record<GameMode, { label: string; baseMinutes: number; incSeconds: number }> = {
  BULLET: { label: "Bullet", baseMinutes: 1, incSeconds: 0 },
  BLITZ: { label: "Blitz", baseMinutes: 5, incSeconds: 0 },
  RAPID: { label: "Rapid", baseMinutes: 10, incSeconds: 0 },
  CLASSICAL: { label: "Classical", baseMinutes: 30, incSeconds: 0 },
};

export type TournamentSummary = {
  id: string;
  name: string;
  creatorId: string;
  classId?: string | null;
  format: TournamentFormat;
  status: TournamentStatus;
  baseSeconds: number;
  incSeconds: number;
  category: string;
  maxParticipants?: number;
  bestOf?: number;
  currentRound: number;
  createdAt: string;
  _count?: { participants: number };
};

export type TournamentPairing = {
  id: string;
  tournamentId: string;
  round: number;
  whiteId: string;
  blackId: string | null;
  whiteUsername?: string;
  blackUsername?: string;
  whiteWins?: number;
  blackWins?: number;
  draws?: number;
  winnerId?: string | null;
  gameId: string | null;
  resultApplied: boolean;
};

export type TournamentDetail = TournamentSummary & {
  pairings: TournamentPairing[];
};

export type Standing = {
  rank: number;
  userId: string;
  username?: string;
  points: number;
  buchholz: number;
  wins?: number;
  draws?: number;
  losses?: number;
};

export type ClassSummary = {
  id: string;
  name: string;
  code?: string;
  memberCount: number;
  teacher: { id: string };
};

export function formatLabel(format: TournamentFormat) {
  if (format === "ROUND_ROBIN") return "Aylanma";
  if (format === "SWISS") return "Shveysarcha";
  return "Arena";
}

export function statusLabel(status: TournamentStatus) {
  if (status === "OPEN") return "Ro‘yxatdan o‘tish";
  if (status === "RUNNING") return "Jarayonda";
  return "Yakunlangan";
}

export function controlLabel(baseSeconds: number, incSeconds: number) {
  return `${Math.floor(baseSeconds / 60)}+${incSeconds}`;
}

export function categoryLabel(category: string) {
  const key = category.toUpperCase() as GameMode;
  return GAMEMODE_PRESETS[key]?.label ?? category;
}
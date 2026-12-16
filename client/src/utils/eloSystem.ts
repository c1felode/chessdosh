export type RatingPool = "bullet" | "blitz" | "rapid" | "puzzles";
export type MatchScore = 0 | 0.5 | 1;

export interface RatedPlayer {
  rating: number;
  gamesPlayed: number;
}

export interface RatingState extends RatedPlayer {
  ratingDeviation: number;
  volatility: number;
}

export const ratingPools: RatingPool[] = ["bullet", "blitz", "rapid", "puzzles"];

export function expectedScore(rating: number, opponentRating: number): number {
  return 1 / (1 + 10 ** ((opponentRating - rating) / 400));
}

export function kFactor({ rating, gamesPlayed }: RatedPlayer): number {
  if (gamesPlayed < 30) return 40;
  if (rating >= 2400) return 10;
  return 20;
}

export function calculateRatingChange(
  player: RatedPlayer,
  opponentRating: number,
  score: MatchScore,
): number {
  return Math.round(kFactor(player) * (score - expectedScore(player.rating, opponentRating)));
}

export function calculateMatchChanges(
  player: RatedPlayer,
  opponent: RatedPlayer,
  score: MatchScore,
): { player: number; opponent: number } {
  return {
    player: calculateRatingChange(player, opponent.rating, score),
    opponent: calculateRatingChange(opponent, player.rating, (1 - score) as MatchScore),
  };
}

export function glicko2ImpactFactor(ratingDeviation: number): number {
  const scale = ratingDeviation / 173.7178;
  return 1 / Math.sqrt(1 + (3 * scale ** 2) / Math.PI ** 2);
}

export function hybridExpectedScore(rating: number, opponent: RatingState): number {
  const impact = glicko2ImpactFactor(opponent.ratingDeviation);
  return 1 / (1 + 10 ** (impact * (opponent.rating - rating) / 400));
}

export function calculateHybridRatingChange(
  player: RatingState,
  opponent: RatingState,
  score: MatchScore,
): number {
  return Math.round(kFactor(player) * (score - hybridExpectedScore(player.rating, opponent)));
}

export function calculateHybridMatchChanges(
  player: RatingState,
  opponent: RatingState,
  score: MatchScore,
): { player: number; opponent: number } {
  return {
    player: calculateHybridRatingChange(player, opponent, score),
    opponent: calculateHybridRatingChange(opponent, player, (1 - score) as MatchScore),
  };
}

export function searchWindow(queuedSeconds: number): number {
  return Math.min(300, 50 + 25 * Math.floor(Math.max(0, queuedSeconds) / 3));
}

export function isWithinSearchWindow(
  playerRating: number,
  opponentRating: number,
  queuedSeconds: number,
): boolean {
  return Math.abs(playerRating - opponentRating) <= searchWindow(queuedSeconds);
}

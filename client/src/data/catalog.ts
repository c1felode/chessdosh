import { Chess } from "chess.js";
import type { RatingPool } from "../utils/eloSystem";

export interface RecentMode {
  id: string;
  title: string;
  timeControl: string;
  rating: number;
  pool: RatingPool;
  icon: "zap" | "timer" | "hourglass";
}

export interface RecentGame {
  id: string;
  opponent: string;
  rating: number;
  result: "win" | "loss" | "draw";
  accuracy: number;
  playedAt: string;
  fen: string;
}

export interface LearningLevel {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  accent: string;
}

export interface LearningItem {
  id: string;
  levelId: string;
  order: number;
  title: string;
  description: string;
  fen: string;
  pgnMoves: string[];
  isPublished: boolean;
  rating: number;
}

export interface LeagueEntry {
  id: string;
  rank: number;
  username: string;
  rating: number;
  points: number;
  movement: "promotion" | "safe" | "demotion";
}

export const defaultRecentModes: RecentMode[] = [
  { id: "blitz-3-0", title: "Blits", timeControl: "3+0", rating: 1248, pool: "blitz", icon: "zap" },
  { id: "bullet-1-0", title: "Bullet", timeControl: "1+0", rating: 1116, pool: "bullet", icon: "zap" },
  { id: "rapid-10-0", title: "Rapid", timeControl: "10+0", rating: 1322, pool: "rapid", icon: "hourglass" },
];

export function subscribeRecentModes(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener("chessdosh:recent-modes", onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener("chessdosh:recent-modes", onChange);
  };
}

export function recentModesSnapshot() {
  try {
    return window.localStorage.getItem("chessdosh.recent-modes.v1") ?? "";
  } catch {
    return "";
  }
}

export function parseRecentModes(raw: string): RecentMode[] {
  try {
    const saved = JSON.parse(raw) as Array<{ id?: unknown }>;
    const ordered = saved.flatMap((item) => {
      const mode = typeof item.id === "string" ? defaultRecentModes.find((candidate) => candidate.id === item.id) : undefined;
      return mode ? [mode] : [];
    });
    return [...ordered, ...defaultRecentModes.filter((item) => !ordered.some((savedItem) => savedItem.id === item.id))].slice(0, 3);
  } catch {
    return defaultRecentModes;
  }
}

export const recentGames: RecentGame[] = [
  {
    id: "game-1",
    opponent: "UstozNodir",
    rating: 1284,
    result: "win",
    accuracy: 91,
    playedAt: "12 daqiqa oldin",
    fen: positionAfter(["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"]),
  },
  {
    id: "game-2",
    opponent: "Madina_64",
    rating: 1205,
    result: "loss",
    accuracy: 76,
    playedAt: "Bugun, 14:32",
    fen: positionAfter(["d4", "Nf6", "c4", "e6", "Nc3", "Bb4"]),
  },
  {
    id: "game-3",
    opponent: "SardorChess",
    rating: 1301,
    result: "draw",
    accuracy: 84,
    playedAt: "Kecha, 19:08",
    fen: positionAfter(["e4", "c5", "Nf3", "d6", "d4", "cxd4", "Nxd4"]),
  },
];

function positionAfter(moves: string[]): string {
  const chess = new Chess();
  for (const move of moves) chess.move(move);
  return chess.fen();
}

export const learningLevels: LearningLevel[] = [
  { id: "level-1", number: 1, title: "Boshlang‘ich", subtitle: "Donalar va ilk yurishlar", accent: "mint" },
  { id: "level-2", number: 2, title: "Havaskor", subtitle: "Reja va rivojlanish", accent: "blue" },
  { id: "level-3", number: 3, title: "Klub o‘yinchisi", subtitle: "Taktik naqshlar", accent: "violet" },
  { id: "level-4", number: 4, title: "Usta nomzodi", subtitle: "Hisoblash va yakun", accent: "amber" },
  { id: "level-5", number: 5, title: "Grossmeyster", subtitle: "Strategik mahorat", accent: "rose" },
];

const exerciseLines = [
  { moves: [] as string[], answer: "e4" },
  { moves: [] as string[], answer: "d4" },
  { moves: [] as string[], answer: "Nf3" },
  { moves: [] as string[], answer: "c4" },
  { moves: ["e4", "e5"], answer: "Nf3" },
  { moves: ["e4", "c5"], answer: "Nf3" },
  { moves: ["d4", "d5"], answer: "c4" },
  { moves: ["e4", "e5", "Nf3", "Nc6"], answer: "Bb5" },
  { moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"], answer: "Ba4" },
  { moves: ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "Nf6"], answer: "O-O" },
];

const academyTitles = [
  ["Taxtani tanib oling", "Markazni egallash", "Otni rivojlantirish", "Piyoda tuzilmasi", "Birinchi reja", "Ochiq chiziqlar", "Rokirovka va xavfsizlik", "Raqib yurishini o‘qing", "Almashuv asoslari", "Birinchi mat"],
  ["Ochilish tamoyillari", "Tempni qadrlash", "Fil va ot juftligi", "Zaif kataklar", "Yarim ochiq chiziq", "Faol donalar", "Qirol xavfsizligi", "Piyoda ko‘pchiligi", "Raqib rejasini buzish", "Rejani yakunlash"],
  ["Ikki tomonlama hujum", "Bog‘lash", "Shax bilan vilka", "Orqa qator mati", "Himoyachini yo‘qotish", "Oraliq yurish", "Qurbonlikni hisoblash", "Taktik himoya", "Kombinatsiyani topish", "Hisoblash mashqi"],
  ["O‘tgan piyoda", "Shoh faolligi", "Lada yakuni", "Piyoda kvadrati", "Uzoq diagonal", "Minorali yakun", "Raqibni zugzwangga qo‘yish", "Ikki zaiflik", "Aniq hisoblash", "Yakuniy texnika"],
  ["Pozitsion qurbonlik", "Yomon donani almashtirish", "Rejani o‘zgartirish", "Kritik pozitsiya", "Nomutanosibliklar", "Profilaktika", "Murakkab hisoblash", "Uzoq muddatli bosim", "Partiyani yopish", "Grossmeystercha tahlil"],
];

const puzzleTitles = [
  ["Bir yurishda mat", "Qirolga hujum", "Himoyachini chalg‘itish", "Yagona aniq yurish", "Shaxlar ketma-ketligi", "Mat tahdidini toping", "Zaif katak", "To‘g‘ri almashuv", "Piyoda yurishi", "Mat naqshi"],
  ["Ot vilkasi", "Bog‘lash taktikasi", "Ikki tomonlama zarba", "Ochiq hujum", "Oraliq shax", "Himoyachini olib tashlash", "Piyoda vilkasi", "Lada faolligi", "Qirolni siqish", "Kombinatsiya"],
  ["Ikki yurishda mat", "Vilka va shax", "Chalg‘itish", "Yem tashlash", "Orqa qator", "Ochilayotgan hujum", "Qurbonlik", "Yashirin tahdid", "Taktik zarba", "Aniq hisob"],
  ["Endshpil taktikasi", "O‘tgan piyoda", "Rux yakuni", "Shohning kirib kelishi", "Piyodani ushlash", "Patdan qutulish", "Diagonal nazorati", "Oxirgi himoya", "Yakka piyoda", "Yakuniy yurish"],
  ["Murakkab kombinatsiya", "Usta matni", "Bir nechta tahdid", "Pozitsion qurbonlik", "Nozik himoya", "Kritik yurish", "Taktik yechim", "Ikki rejali zarba", "Murakkab endshpil", "Chempionlik masalasi"],
];

const puzzlePosition = "7k/5Q2/6K1/8/8/8/8/8 w - - 0 1";

function buildItems(module: "academy" | "puzzles", titles: string[][]): LearningItem[] {
  return learningLevels.flatMap((level, levelIndex) =>
    titles[levelIndex].map((title, orderIndex) => {
      const line = exerciseLines[orderIndex];
      const chess = new Chess(module === "puzzles" && orderIndex === 0 && levelIndex === 0 ? puzzlePosition : undefined);
      for (const move of module === "puzzles" && orderIndex === 0 && levelIndex === 0 ? [] : line.moves) chess.move(move);
      return {
        id: `${module}-${level.id}-${String(orderIndex + 1).padStart(2, "0")}`,
        levelId: level.id,
        order: orderIndex + 1,
        title,
        description: module === "academy"
          ? `${title} bo‘yicha qisqa mashqni bajaring va taxtadagi rejangizni mustahkamlang.`
          : `${title} mavzusidagi pozitsiyada eng kuchli yurishni toping.`,
        fen: module === "puzzles" && orderIndex === 0 && levelIndex === 0 ? puzzlePosition : chess.fen(),
        pgnMoves: module === "puzzles" && orderIndex === 0 && levelIndex === 0 ? ["Qg7#"] : [line.answer],
        isPublished: true,
        rating: 800 + levelIndex * 180 + orderIndex * 18,
      };
    }),
  );
}

export const academyLessons = buildItems("academy", academyTitles);
export const puzzleLessons = buildItems("puzzles", puzzleTitles);

export const mockFriends = [
  { id: "friend-1", username: "UstozNodir", rating: 1462, rapid: 1510, blitz: 1462, bullet: 1288, online: true, country: "🇺🇿" },
  { id: "friend-2", username: "Madina_64", rating: 1320, rapid: 1320, blitz: 1264, bullet: 1189, online: true, country: "🇺🇿" },
  { id: "friend-3", username: "SardorChess", rating: 1396, rapid: 1396, blitz: 1342, bullet: 1220, online: false, country: "🇺🇿" },
  { id: "friend-4", username: "KnightRunner", rating: 1294, rapid: 1402, blitz: 1294, bullet: 1216, online: false, country: "🇰🇿" },
];

export const leagueStandings: LeagueEntry[] = [
  { id: "player-1", rank: 1, username: "UstozNodir", rating: 1462, points: 1840, movement: "promotion" },
  { id: "player-2", rank: 2, username: "SardorChess", rating: 1396, points: 1650, movement: "promotion" },
  { id: "player-3", rank: 3, username: "Madina_64", rating: 1320, points: 1410, movement: "promotion" },
  { id: "player-4", rank: 4, username: "KnightRunner", rating: 1294, points: 1180, movement: "safe" },
  { id: "player-5", rank: 5, username: "ChessDosh", rating: 1248, points: 1020, movement: "safe" },
  { id: "player-6", rank: 6, username: "AzizaKnight", rating: 1165, points: 760, movement: "demotion" },
  { id: "player-7", rank: 7, username: "Bekzod_200", rating: 1084, points: 540, movement: "demotion" },
];

export function recordRecentMode(mode: RecentMode): RecentMode[] {
  const next = [mode, ...defaultRecentModes.filter((item) => item.id !== mode.id)].slice(0, 3);
  try {
    window.localStorage.setItem("chessdosh.recent-modes.v1", JSON.stringify(next));
    window.dispatchEvent(new Event("chessdosh:recent-modes"));
  } catch {
    // Keep the current selection even when browser storage is unavailable.
  }
  return next;
}

import { Chess } from "chess.js";
import type { RatingPool } from "../utils/eloSystem";

export interface RecentMode {
  id: string;
  title: string;
  timeControl: string;
  pool: RatingPool;
  icon: "zap" | "timer" | "hourglass";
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

export const defaultRecentModes: RecentMode[] = [
  { id: "blitz-3-0", title: "Blits", timeControl: "3+0", pool: "blitz", icon: "zap" },
  { id: "bullet-1-0", title: "Bullet", timeControl: "1+0", pool: "bullet", icon: "zap" },
  { id: "rapid-10-0", title: "Rapid", timeControl: "10+0", pool: "rapid", icon: "hourglass" },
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

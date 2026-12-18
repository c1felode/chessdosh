export type LearningItem = {
  id: string; title: string; description: string; fen: string; pgnMoves: string[];
  rating: number; order: number; levelId: string; isPublished: boolean;
};

export const learningLevels = [
  [1, "Boshlang‘ich", "Donalar va asoslar", "green"],
  [2, "Shoh va mot", "Shoh xavfsizligi", "amber"],
  [3, "Taktika", "Eng kuchli yurishlar", "violet"],
  [4, "Debyut", "O‘yinni boshlash", "blue"],
  [5, "Endshpil", "Partiyani yakunlash", "green"],
].map(([number, title, subtitle, accent]) => ({
  id: String(number), number: Number(number), title: String(title), subtitle: String(subtitle), accent: String(accent),
}));

export const defaultRecentModes = [
  { id: "bullet", pool: "bullet", icon: "zap", title: "Bullet", timeControl: "60+0" },
  { id: "blitz", pool: "blitz", icon: "timer", title: "Blits", timeControl: "180+2" },
  { id: "rapid", pool: "rapid", icon: "hourglass", title: "Rapid", timeControl: "600+0" },
] as const;
type Mode = typeof defaultRecentModes[number];
const key = "chessdosh.recent-modes.v1";

export function recentModesSnapshot() {
  try { return localStorage.getItem(key) ?? ""; } catch { return ""; }
}
export function subscribeRecentModes(onChange: () => void) {
  window.addEventListener(key, onChange);
  window.addEventListener("storage", onChange);
  return () => { window.removeEventListener(key, onChange); window.removeEventListener("storage", onChange); };
}
export function parseRecentModes(raw: string): Mode[] {
  try {
    const ids: unknown = JSON.parse(raw);
    if (Array.isArray(ids)) {
      return [...new Set([...ids, ...defaultRecentModes.map(mode => mode.id)])].flatMap(id =>
        defaultRecentModes.filter(mode => mode.id === id),
      );
    }
  } catch { /* Use defaults for unavailable or invalid storage. */ }
  return [...defaultRecentModes];
}
export function recordRecentMode(mode: Mode) {
  try {
    const others = parseRecentModes(recentModesSnapshot()).filter(item => item.id !== mode.id);
    localStorage.setItem(key, JSON.stringify([mode.id, ...others.map(item => item.id)]));
    window.dispatchEvent(new Event(key));
  } catch { /* Quick play works without storage. */ }
}

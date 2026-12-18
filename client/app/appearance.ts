"use client";

import { useSyncExternalStore } from "react";
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";

export const boards = {
  green: ["#eeeed2", "#769656"], blue: ["#e3ebf5", "#7896bd"],
  brown: ["#f0d9b5", "#b58863"], grey: ["#e5e6e7", "#929aa3"],
  beige: ["#f7ead3", "#b9a287"], red: ["#e8d9d4", "#ae6865"],
  purple: ["#eee2f2", "#9e81ad"], night: ["#d4d5db", "#717886"],
  oak: ["repeating-linear-gradient(8deg,#edcba1 0 5px,#e4bf91 6px 9px)", "repeating-linear-gradient(8deg,#bd905d 0 5px,#ae8050 6px 9px)"],
  stone: ["linear-gradient(125deg,#f1eddf,#d4cab5)", "linear-gradient(125deg,#b0aa94,#807762)"],
  marble: ["repeating-linear-gradient(145deg,#f2ecec 0 18px,#d8d0db 19px 20px)", "repeating-linear-gradient(145deg,#ae9fac 0 18px,#907f91 19px 20px)"],
  metal: ["linear-gradient(135deg,#f0f2f4,#bac5cf)", "linear-gradient(135deg,#a1abb6,#75808d)"],
};
export const pieceStyles = ["classic", "volume", "outline", "cartoon", "wood", "neon"] as const;
export const presets = {
  classic: ["green", "classic"], school: ["blue", "outline"],
  night: ["night", "neon"], wood: ["oak", "wood"],
} as const;
export type Appearance = {
  board: keyof typeof boards;
  pieces: typeof pieceStyles[number];
  preset: keyof typeof presets | "";
  coords: "inside" | "outside" | "off";
  motion: "both" | "click" | "drag";
  last: boolean;
  legal: boolean;
};
export const defaults: Appearance = { board: "green", pieces: "classic", preset: "classic", coords: "inside", motion: "both", last: true, legal: true };
const key = "chessdosh.settings.v1";
const event = "chessdosh:settings";
const snapshot = () => { try { return localStorage.getItem(key) ?? ""; } catch { return ""; } };
function subscribe(listener: () => void) {
  window.addEventListener(event, listener);
  window.addEventListener("storage", listener);
  return () => { window.removeEventListener(event, listener); window.removeEventListener("storage", listener); };
}
export function useAppearance(): Appearance {
  const raw = useSyncExternalStore(subscribe, snapshot, () => "");
  try {
    const s = JSON.parse(raw) as Appearance;
    return {
      board: Object.hasOwn(boards, s.board) ? s.board : defaults.board,
      pieces: pieceStyles.includes(s.pieces) ? s.pieces : defaults.pieces,
      preset: Object.hasOwn(presets, s.preset) ? s.preset : "",
      coords: ["inside", "outside", "off"].includes(s.coords) ? s.coords : defaults.coords,
      motion: ["both", "click", "drag"].includes(s.motion) ? s.motion : defaults.motion,
      last: typeof s.last === "boolean" ? s.last : defaults.last,
      legal: typeof s.legal === "boolean" ? s.legal : defaults.legal,
    };
  } catch { return defaults; }
}
export function saveAppearance(value: Appearance) {
  localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new Event(event));
}

export async function syncAppearance(token: string, signal: AbortSignal) {
  const previous = snapshot();
  const response = await fetch(`${API_URL}/me/settings`, { headers: { Authorization: `Bearer ${token}` }, signal });
  if (!response.ok) throw new Error("Settings unavailable");
  const { settings } = await response.json();
  if (!signal.aborted && previous === snapshot()) saveAppearance(settings ?? defaults);
}

export async function persistAppearance(value: Appearance, token?: string) {
  if (token) {
    const response = await fetch(`${API_URL}/me/settings`, {
      method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(value), signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw new Error("Settings unavailable");
  }
  saveAppearance(value);
}

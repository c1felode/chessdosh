"use client";

import { useEffect, useState } from "react";
import { API_URL } from "../../app/appearance";
import type { LearningItem } from "./catalog";

type Lesson = { id: string; level: number; title: { uz: string }; text: { uz: string }; fen: string; solution: string[] };
type Puzzle = { id: string; title: string; fen: string; rating: number };

export function useCatalog(module: "academy" | "puzzles", revision = 0) {
  const [data, setData] = useState<{ module: typeof module; revision: number; items: LearningItem[]; error: boolean } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`${API_URL}/${module === "academy" ? "academy/lessons" : "puzzles"}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const rows = await response.json();
        const lessons = module === "academy" ? (rows as Lesson[]).map(lesson => ({
          id: lesson.id, title: lesson.title.uz, description: lesson.text.uz, fen: lesson.fen,
          pgnMoves: lesson.solution, rating: 0, levelId: String(Math.max(1, Math.min(5, lesson.level))),
        })) : (rows as Puzzle[]).map(puzzle => ({
          ...puzzle, description: "Eng yaxshi yurishni toping.", pgnMoves: [], levelId: String(Math.max(1, Math.min(5, Math.floor((puzzle.rating - 800) / 300) + 1))),
        }));
        const counts = new Map<string, number>();
        const items = lessons.map(item => {
          const order = (counts.get(item.levelId) ?? 0) + 1;
          counts.set(item.levelId, order);
          return { ...item, order, isPublished: true };
        });
        if (!controller.signal.aborted) setData({ module, revision, items, error: false });
      } catch {
        if (!controller.signal.aborted) setData({ module, revision, items: [], error: true });
      }
    })();
    return () => controller.abort();
  }, [module, revision]);
  const current = data?.module === module && data.revision === revision ? data : null;
  return { items: current?.items ?? [], error: current?.error ?? false, loading: !current };
}

"use client";

import { useEffect, useState } from "react";
import type { Color } from "chess.js";
import { BookOpen, CheckCircle2, LoaderCircle, ShieldAlert, Sparkles, Trophy, X } from "lucide-react";
import { parsePgn, reviewGame, type ReviewSummary } from "../game-review";
import { Button } from "./button";

const summaryItems = [
  { key: "blunder", label: "Qo‘pol xato", icon: ShieldAlert },
  { key: "brilliant", label: "Ajoyib yurish", icon: Sparkles },
  { key: "theory", label: "Nazariy yurish", icon: BookOpen },
  { key: "good", label: "Yaxshi yurish", icon: CheckCircle2 },
] as const;

export function GameResultDialog({
  title,
  opponent,
  description,
  pgn,
  color,
  ratingChange,
  reviewError,
  onReview,
  onClose,
  onNewGame,
}: {
  title: string;
  opponent: string;
  description?: string;
  pgn: string;
  color: Color;
  ratingChange?: number | null;
  reviewError?: string;
  onReview: () => void;
  onClose: () => void;
  onNewGame?: () => void;
}) {
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [progress, setProgress] = useState({ complete: 0, total: 0 });
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve()
      .then(() => parsePgn(pgn))
      .then((moves) => reviewGame(moves, color, (complete, total) => setProgress({ complete, total }), controller.signal))
        .then(setSummary)
        .catch((failure: unknown) => {
          if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Tahlil bajarilmadi.");
        });
    return () => controller.abort();
  }, [pgn, color]);

  return (
    <div className="modal-backdrop game-result-backdrop">
      <section className="game-result-dialog" role="dialog" aria-modal="true" aria-labelledby="game-result-title">
        <button className="game-result-close" type="button" aria-label="Yopish" onClick={onClose}><X size={20} /></button>
        <div className="game-result-heading">
          <span className="game-result-trophy"><Trophy size={27} /></span>
          <p className="eyebrow">PARTIYA YAKUNLANDI</p>
          <h2 id="game-result-title">{title}</h2>
          <p>{description ?? `${opponent} ustidan g‘alaba`}</p>
          {ratingChange != null && <span className="game-result-rating">Reyting {ratingChange >= 0 ? "+" : ""}{ratingChange}</span>}
        </div>
        <div className="game-result-stats">
          {summaryItems.map(({ key, label, icon: Icon }) => (
            <div className={`game-result-stat ${key}`} key={key}>
              <span><Icon size={16} /></span>
              <strong>{summary?.counts[key] ?? "—"}</strong>
              <small>{label}</small>
            </div>
          ))}
        </div>
        <p className="game-result-analysis" role="status">
          {summary ? "Yurishlar Stockfish Lite yordamida tahlil qilindi."
            : error ? error
              : `Tahlil qilinmoqda… ${progress.complete}/${progress.total} yurish`}
        </p>
        {!summary && !error && <LoaderCircle className="game-result-spinner" size={18} aria-label="Tahlil qilinmoqda" />}
        {reviewError && <p className="error" role="alert">{reviewError}</p>}
        <div className="game-result-actions">
          <Button className="wide-button" onClick={onReview}><BookOpen size={17} /> Partiya hisoboti</Button>
          {onNewGame && <Button className="wide-button" variant="secondary" onClick={onNewGame}>Yangi partiya</Button>}
        </div>
      </section>
    </div>
  );
}

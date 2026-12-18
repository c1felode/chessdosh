"use client";

import { BookOpen, Home, RotateCcw, Trophy, X } from "lucide-react";
import { Button } from "./button";

export function GameResultDialog({
  title,
  opponent,
  description,
  ratingChange,
  reviewError,
  newGameLabel = "Yangi partiya",
  onHome,
  onNewGame,
  onReview,
  onClose,
}: {
  title: string;
  opponent: string;
  description?: string;
  ratingChange?: number | null;
  reviewError?: string;
  newGameLabel?: string;
  onHome: () => void;
  onNewGame: () => void;
  onReview: () => void;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop game-result-backdrop">
      <section className="game-result-dialog" role="dialog" aria-modal="true" aria-labelledby="game-result-title">
        <button className="game-result-close" type="button" aria-label="Yopish" onClick={onClose}>
          <X size={20} />
        </button>
        <div className="game-result-heading">
          <span className="game-result-trophy">
            <Trophy size={27} />
          </span>
          <p className="eyebrow">PARTIYA YAKUNLANDI</p>
          <h2 id="game-result-title">{title}</h2>
          <p>{description ?? `${opponent} ustidan g‘alaba`}</p>
          {ratingChange != null && (
            <span className="game-result-rating">
              Reyting {ratingChange >= 0 ? "+" : ""}
              {ratingChange}
            </span>
          )}
        </div>
        {reviewError && (
          <p className="error" role="alert">
            {reviewError}
          </p>
        )}
        <div className="game-result-actions">
          <Button className="wide-button" variant="secondary" onClick={onHome}>
            <Home size={17} /> Bosh sahifaga
          </Button>
          <Button className="wide-button" onClick={onNewGame}>
            <RotateCcw size={17} /> {newGameLabel}
          </Button>
          <Button className="wide-button" variant="secondary" onClick={onReview}>
            <BookOpen size={17} /> Tahlil qilish
          </Button>
        </div>
      </section>
    </div>
  );
}
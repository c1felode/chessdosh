"use client";

import { useEffect } from "react";
import { Swords } from "lucide-react";

export function MatchFoundDialog({
  opponent,
  onClose,
}: {
  opponent: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const timer = window.setTimeout(onClose, 2000);
    return () => window.clearTimeout(timer);
  }, [onClose]);

  return (
    <div className="modal-backdrop game-result-backdrop">
      <section
        className="game-result-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="match-found-title"
      >
        <div className="game-result-heading">
          <span className="match-found-icon">
            <Swords size={27} />
          </span>
          <p className="eyebrow">RAQIB TOPILDI</p>
          <h2 id="match-found-title">{opponent}</h2>
          <p>Partiya hozir boshlanmoqda…</p>
        </div>
      </section>
    </div>
  );
}
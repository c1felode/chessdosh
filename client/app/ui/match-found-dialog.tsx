"use client";

import { Swords, X } from "lucide-react";
import { Button } from "./button";

export function MatchFoundDialog({ opponent, onClose }: {
  opponent: string;
  onClose: () => void;
}) {
  return (
    <div className="modal-backdrop game-result-backdrop">
      <section className="game-result-dialog match-found-dialog" role="dialog" aria-modal="true"
        aria-labelledby="match-found-title" aria-describedby="match-found-description">
        <button className="game-result-close" type="button" aria-label="Yopish" onClick={onClose}><X size={20} /></button>
        <div className="game-result-heading">
          <span className="match-found-icon"><Swords size={27} /></span>
          <p className="eyebrow">ONLAYN PARTIYA</p>
          <h2 id="match-found-title">Raqib topildi!</h2>
          <p id="match-found-description" className="match-found-opponent">{opponent}</p>
          <p>Partiya boshlandi. Omad!</p>
        </div>
        <Button className="wide-button" onClick={onClose}>O‘yinga o‘tish</Button>
      </section>
    </div>
  );
}

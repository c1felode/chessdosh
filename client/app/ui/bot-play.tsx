"use client";

import { Chess } from "chess.js";
import { Activity, BookOpen, Bot, RefreshCw, Shield, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ChessBoard, type BoardMove } from "../chess-board";
import { GameResultDialog } from "./game-result-dialog";
import { Button } from "./button";
import { StockfishEngine } from "../stockfish";

const skillByLevel = [0, 2, 4, 6, 8, 11, 14, 18];
const timeByLevel = [100, 150, 200, 300, 400, 600, 800, 1000];

export function BotPlay({ modeSwitcher }: { modeSwitcher: ReactNode }) {
  const router = useRouter();
  const [chess, setChess] = useState(() => new Chess());
  const [botLevel, setBotLevel] = useState(3);
  const [engineStatus, setEngineStatus] = useState("Sizning navbatingiz");
  const [resultDismissed, setResultDismissed] = useState(false);
  const [reviewError, setReviewError] = useState("");

  useEffect(() => {
    if (chess.turn() !== "b" || chess.isGameOver()) return;
    const position = chess.fen();
    const engine = new StockfishEngine();
    let active = true;
    void engine.initialize(skillByLevel[botLevel - 1])
      .then(() => engine.search(position, `go movetime ${timeByLevel[botLevel - 1]}`))
      .then(({ bestMove }) => {
        if (!active) return;
        if (!bestMove) throw new Error("Dvigatel yurish topmadi.");
        const next = new Chess(position);
        next.move({
          from: bestMove.slice(0, 2),
          to: bestMove.slice(2, 4),
          promotion: bestMove[4] as "q" | "r" | "b" | "n" | undefined,
        });
        setChess(next);
        setEngineStatus(next.isGameOver() ? "Partiya yakunlandi" : "Sizning navbatingiz");
      })
      .catch(() => {
        if (active) setEngineStatus("Bot dvigateli yuklanmadi");
      })
      .finally(() => engine.terminate());
    return () => {
      active = false;
      engine.terminate();
    };
  }, [chess, botLevel]);

  function moveAgainstBot(move: BoardMove) {
    const next = new Chess(chess.fen());
    next.move(move);
    setChess(next);
    setEngineStatus(next.isGameOver() ? "Partiya yakunlandi" : "Bot javob bermoqda…");
  }

  function newGame() {
    setChess(new Chess());
    setEngineStatus("Sizning navbatingiz");
    setResultDismissed(false);
    setReviewError("");
  }

  function openReview() {
    try {
      sessionStorage.setItem("chessdosh:local-review:bot", chess.pgn());
      router.push("/play/review/bot?color=w");
    } catch {
      setReviewError("Partiya hisobotini saqlab bo‘lmadi. Brauzer xotirasi sozlamalarini tekshiring.");
    }
  }

  const displayedEngineStatus = chess.turn() === "b" && !chess.isGameOver() && engineStatus !== "Bot dvigateli yuklanmadi"
    ? "Bot o‘ylayapti…"
    : engineStatus;
  const botResult = chess.isGameOver()
    ? chess.isDraw()
      ? { title: "Durang", description: "Siz Chessdosh bot bilan durang o‘ynadingiz." }
      : chess.turn() === "b"
        ? { title: "G‘alaba!", description: "Siz Chessdosh botni mag‘lub qildingiz!" }
        : { title: "Yutqazdingiz", description: "Chessdosh bot sizni mat qildi." }
    : null;

  return (
    <section className="play-layout play-page-layout">
      <div className="play-board-column">
        <div className="board-player-card">
          <div className="avatar bot-avatar"><Bot size={20} /></div>
          <div><strong>Chessdosh bot</strong><small>Daraja {botLevel} · Stockfish</small></div>
          <span className="player-rating"><Sparkles size={14} /> {850 + botLevel * 100}</span>
        </div>
        <ChessBoard chess={chess} canMove={chess.turn() === "w" && !chess.isGameOver()}
          onMove={moveAgainstBot} lastMove={chess.history({ verbose: true }).at(-1)} />
        <div className="board-player-card bottom-player">
          <div className="avatar player-avatar">S</div>
          <div><strong>Siz</strong><small>Oq donalar · 1,248</small></div>
          <span className="engine-status"><Activity size={14} /> {displayedEngineStatus}</span>
        </div>
      </div>
      <aside className="side-card play-control-panel">
        {modeSwitcher}
        <div className="panel-title-row"><div><p className="eyebrow">BOT PARTIYASI</p><h2>O‘yin sozlamalari</h2></div><span className="panel-icon"><Bot size={19} /></span></div>
        <label className="control-label" htmlFor="bot-level">Bot darajasi <span>{botLevel}/8</span></label>
        <input id="bot-level" className="range-input" type="range" min="1" max="8" value={botLevel} onChange={(event) => setBotLevel(Number(event.target.value))} />
        <div className="range-labels"><span>Yangi boshlovchi</span><span>Kuchli</span></div>
        <div className="bot-level-card">
          <Shield size={17} />
          <div><strong>{botLevel < 3 ? "Mashq rejimi" : botLevel < 6 ? "Raqobatli o‘yin" : "Kuchli raqib"}</strong><small>Darajani istalgan vaqtda almashtirish mumkin</small></div>
        </div>
        <Button className="wide-button" onClick={newGame}><RefreshCw size={17} /> Yangi partiya</Button>
        <div className="game-state-card">
          <div><span>Partiya holati</span><strong>{chess.isCheckmate() ? "Mat" : chess.isDraw() ? "Durang" : chess.isCheck() ? "Shoh" : "Davom etmoqda"}</strong></div>
          <div><span>Navbat</span><strong>{chess.turn() === "w" ? "Oq donalar" : "Qora donalar"}</strong></div>
        </div>
        {chess.isGameOver() && <Button className="wide-button" variant="secondary" onClick={openReview}><BookOpen size={16} /> Partiya hisoboti</Button>}
      </aside>
      {botResult && !resultDismissed && (
        <GameResultDialog
          title={botResult.title}
          opponent="Chessdosh bot"
          description={botResult.description}
          pgn={chess.pgn()}
          color="w"
          reviewError={reviewError}
          onReview={openReview}
          onClose={() => setResultDismissed(true)}
          onNewGame={newGame}
        />
      )}
    </section>
  );
}

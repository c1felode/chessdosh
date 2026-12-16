"use client";

import { Chess } from "chess.js";
import { Activity, Bot, RefreshCw, Shield, Sparkles } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { ChessBoard, type BoardMove } from "../chess-board";
import { Button } from "./button";

const skillByLevel = [0, 2, 4, 6, 8, 11, 14, 18];
const timeByLevel = [100, 150, 200, 300, 400, 600, 800, 1000];

export function BotPlay({ modeSwitcher }: { modeSwitcher: ReactNode }) {
  const [chess, setChess] = useState(() => new Chess());
  const [botLevel, setBotLevel] = useState(3);
  const [engineStatus, setEngineStatus] = useState("Sizning navbatingiz");

  useEffect(() => {
    if (chess.turn() !== "b" || chess.isGameOver()) return;
    const worker = new Worker("/stockfish/stockfish-19-lite-single.js");
    worker.onmessage = (event) => {
      const line = String(event.data);
      if (line === "uciok") worker.postMessage("isready");
      if (line === "readyok") {
        setEngineStatus("Bot o‘ylayapti…");
        worker.postMessage(`setoption name Skill Level value ${skillByLevel[botLevel - 1]}`);
        worker.postMessage(`position fen ${chess.fen()}`);
        worker.postMessage(`go movetime ${timeByLevel[botLevel - 1]}`);
      }
      if (line.startsWith("bestmove")) {
        const move = line.split(" ")[1];
        if (move && move !== "(none)") {
          const next = new Chess(chess.fen());
          next.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] as "q" | "r" | "b" | "n" | undefined });
          setChess(next);
          setEngineStatus(next.isGameOver() ? "Partiya yakunlandi" : "Sizning navbatingiz");
        }
        worker.terminate();
      }
    };
    worker.onerror = () => setEngineStatus("Bot dvigateli yuklanmadi");
    worker.postMessage("uci");
    return () => worker.terminate();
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
  }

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
          <span className="engine-status"><Activity size={14} /> {engineStatus}</span>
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
      </aside>
    </section>
  );
}

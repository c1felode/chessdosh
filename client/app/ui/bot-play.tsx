"use client";

import { Chess } from "chess.js";
import { Activity, Bot, Home, Shield, Plus, Swords, UserRound, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ChessBoard, type BoardMove } from "../chess-board";
import { GameResultDialog } from "./game-result-dialog";
import { Button } from "./button";
import { StockfishEngine } from "../stockfish";
import { explainMove, preserveGame } from "../game-review";
import { useAccount } from "./ui-providers";
import { useRatings } from "./use-ratings";

const skillByLevel = [0, 2, 4, 6, 8, 11, 14, 18];
const timeByLevel = [100, 150, 200, 300, 400, 600, 800, 1000];

export function BotPlay() {
  const router = useRouter();
  const { account } = useAccount();
  const { ratings } = useRatings();
  const rating = ratings?.BLITZ;
  const [chess, setChess] = useState(() => new Chess());
  const [botLevel, setBotLevel] = useState(3);
  const [engineStatus, setEngineStatus] = useState("Sizning navbatingiz");
  const [resultDismissed, setResultDismissed] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [restartPrompt, setRestartPrompt] = useState<"new-game" | "home" | null>(null);
  const [engineGeneration, restartEngine] = useState(0);
  const [premove, setPremove] = useState<BoardMove | null>(null);
  const queued = useRef<BoardMove | null>(null);
  const engineSession = useRef<{ engine: StockfishEngine; ready: Promise<void> } | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [moveIndex, setMoveIndex] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState("Yurishlar");
  const movesRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const panel = movesRef.current;
    if (panel && moveIndex === null) panel.scrollTop = panel.scrollHeight;
  }, [chess, moveIndex, activeTab, feedback]);

  useEffect(() => {
    const toggleSound = () => setSoundEnabled((enabled) => !enabled);
    window.addEventListener("chessdosh:toggle-sounds", toggleSound);
    return () => window.removeEventListener("chessdosh:toggle-sounds", toggleSound);
  }, []);

  useEffect(() => {
    const engine = new StockfishEngine();
    const ready = engine.initialize(skillByLevel[botLevel - 1]);
    void ready.catch(() => {});
    engineSession.current = { engine, ready };
    return () => { engineSession.current = null; engine.terminate(); };
  }, [botLevel, engineGeneration]);

  function queueMove(move: BoardMove | null) {
    queued.current = move;
    setPremove(move);
  }

  useEffect(() => {
    if (chess.turn() !== "b" || chess.isGameOver()) return;
    const position = chess.fen();
    const session = engineSession.current;
    if (!session) return;
    let active = true;
    void session.ready
      .then(() => session.engine.search(position, `go movetime ${timeByLevel[botLevel - 1]}`))
      .then(({ bestMove }) => {
        if (!active) return;
        if (!bestMove) throw new Error("Dvigatel yurish topmadi.");
        const next = preserveGame(chess);
        next.move({
          from: bestMove.slice(0, 2),
          to: bestMove.slice(2, 4),
          promotion: bestMove[4] as "q" | "r" | "b" | "n" | undefined,
        });
        const pending = queued.current;
        queueMove(null);
        if (pending && !next.isGameOver()) {
          try { setFeedback(explainMove(next.move(pending))); }
          catch { setFeedback("Oldindan tanlangan yurish yangi pozitsiyada mumkin emas."); }
        }
        setChess(next);
        setEngineStatus(next.isGameOver() ? "Partiya yakunlandi" : "Sizning navbatingiz");
      })
      .catch((error) => {
        if (active) console.error("Stockfish search", error);
        if (active) setEngineStatus("Bot dvigateli yuklanmadi");
      });
    return () => {
      active = false;
    };
  }, [chess, botLevel, engineGeneration]);

  function moveAgainstBot(move: BoardMove) {
    const next = preserveGame(chess);
    const played = next.move(move);
    setFeedback(explainMove(played));
    if (soundEnabled) {
      const AudioContextClass = window.AudioContext;
      if (AudioContextClass) {
        const audio = new AudioContextClass();
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.frequency.value = played.captured ? 430 : 300;
        gain.gain.setValueAtTime(0.08, audio.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.08);
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start();
        oscillator.stop(audio.currentTime + 0.08);
        oscillator.onended = () => void audio.close();
      }
    }
    setChess(next);
    setEngineStatus(next.isGameOver() ? "Partiya yakunlandi" : "Bot javob bermoqda…");
  }

  function newGame() {
    queueMove(null);
    setFeedback("");
    setRestartPrompt(null);
    restartEngine(value => value + 1);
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
  const movePairs = chess.history().reduce<{ number: number; white?: string; black?: string }[]>((pairs, san, index) => {
    const number = Math.floor(index / 2) + 1;
    if (index % 2 === 0) pairs.push({ number, white: san });
    else pairs[pairs.length - 1].black = san;
    return pairs;
  }, []);

  return (
    <section className="game-screen bot-game-screen">
      <div className="game-board-column">
        <div className="game-player-card">
          <div className="game-player-left">
            <button
              type="button"
              className="icon-button"
              onClick={() => {
                if (chess.history().length && !chess.isGameOver()) setRestartPrompt("home");
                else router.push("/");
              }}
              aria-label="Bosh sahifaga qaytish"
              title="Bosh sahifaga qaytish"
            >
              <Home size={18} />
            </button>
            <div className="avatar bot-avatar"><Bot size={20} /></div>
            <div className="game-player-name"><strong>Chessdosh bot</strong><small>● Tayyor · Stockfish</small></div>
          </div>
          <span className="game-player-rating">{850 + botLevel * 100} <small>elo</small></span>
        </div>
        <ChessBoard chess={moveIndex === null ? chess : preserveGame(chess, moveIndex)} canMove={moveIndex === null && chess.turn() === "w" && !chess.isGameOver()}
          onMove={moveAgainstBot} lastMove={chess.history({ verbose: true }).at(-1)}
          onPremove={chess.turn() === "b" && !chess.isGameOver() ? queueMove : undefined} premove={premove} />
        <div className="game-player-card bottom-player">
          <div className="avatar player-avatar">S</div>
          <div className="game-player-name"><strong>{account?.user.username ?? "Siz"}</strong><small>● Ulangan</small></div>
          <span className="game-player-rating">{account ? rating ?? "…" : "Mehmon"} <small>{account ? "elo" : ""}</small></span>
          <span className="engine-status"><Activity size={14} /> {displayedEngineStatus}</span>
        </div>
      </div>
      <aside className="game-right-panel">
        <div className="game-action-tabs">
          <button className="selected"><Zap size={18} /><span>Analiz</span></button>
          <button onClick={() => { if (chess.history().length && !chess.isGameOver()) setRestartPrompt("new-game"); else newGame(); }}><Plus size={18} /><span>Yangi partiya</span></button>
          <button><Swords size={18} /><span>Partiyalar</span></button>
          <button><UserRound size={18} /><span>Shaxmatchilar</span></button>
        </div>
        <div className="game-info-tabs">
          <button className={activeTab === "Yurishlar" ? "selected" : ""} onClick={() => setActiveTab("Yurishlar")}>Yurishlar</button>
          <button className={activeTab === "Chat" ? "selected" : ""} onClick={() => setActiveTab("Chat")}>Chat</button>
          <button className={activeTab === "Ma’lumot" ? "selected" : ""} onClick={() => setActiveTab("Ma’lumot")}>Ma’lumot</button>
          <button className={activeTab === "Debyut" ? "selected" : ""} onClick={() => setActiveTab("Debyut")}>Debyut</button>
        </div>
        <div className="game-panel-heading"><span><Activity size={14} /> {movePairs.length ? chess.history().length < 6 ? "O‘yin boshlandi" : "Partiya davom etmoqda" : "Ochilish"}</span><span className="game-analysis-engine">● Stockfish</span></div>
        <div className="game-opening-name">{chess.history().length >= 4 ? "Ochilish davom etmoqda" : "Erkin partiya"}<small>Daraja {botLevel}/8</small></div>
        {activeTab === "Yurishlar" && <div className="game-panel-body game-move-list" ref={movesRef} aria-label="Partiya yurishlari">
          {movePairs.length ? movePairs.map((pair,index) => <div className="game-move-pair" key={pair.number}><span className="game-move-number">{pair.number}.</span><button className={moveIndex === index * 2 + 1 ? "active" : ""} onClick={() => setMoveIndex(index * 2 + 1)}>{pair.white}</button><button className={moveIndex === index * 2 + 2 ? "active" : ""} onClick={() => setMoveIndex(index * 2 + 2)}>{pair.black ?? ""}</button></div>) : <p className="game-empty-moves">Yurishlar shu yerda ko‘rinadi</p>}
          {feedback && <div className="bot-live-feedback"><strong>Yurish izohi</strong><p>{feedback}</p></div>}
        </div>}
        {activeTab === "Chat" && <div className="game-chat-empty">Maslahat va yurish izohlari shu yerda ko‘rinadi</div>}
        {activeTab === "Ma’lumot" && <div className="game-chat-empty">{botResult?.description ?? "Partiya davom etmoqda"}<br />Daraja {botLevel} · Stockfish</div>}
        {activeTab === "Debyut" && <div className="game-chat-empty">{movePairs.length >= 2 ? "Ochilish aniqlanmoqda" : "Erkin partiya"}<br />{movePairs.slice(0, 6).map(pair => `${pair.number}. ${pair.white} ${pair.black ?? ""}`).join(" ")}</div>}
        <div className="bot-panel-controls"><label className="control-label" htmlFor="bot-level">Bot darajasi <span>{botLevel}/8</span></label><input id="bot-level" className="range-input" type="range" min="1" max="8" value={botLevel} onChange={(event) => setBotLevel(Number(event.target.value))} /><div className="range-labels"><span>Yangi boshlovchi</span><span>Kuchli</span></div></div>
        <div className="bot-level-card">
          <Shield size={17} />
          <div><strong>{botLevel < 3 ? "Mashq rejimi" : botLevel < 6 ? "Raqobatli o‘yin" : "Kuchli raqib"}</strong><small>Darajani istalgan vaqtda almashtirish mumkin</small></div>
        </div>
        {premove && <Button variant="secondary" onClick={() => queueMove(null)}>{premove.from} → {premove.to} · Bekor qilish</Button>}
        {engineStatus === "Bot dvigateli yuklanmadi" && <Button variant="secondary" onClick={() => {
          setEngineStatus("Bot o‘ylayapti…");
          restartEngine(value => value + 1);
        }}>Qayta urinish</Button>}
        <div className="game-state-card">
          <div><span>Partiya holati</span><strong>{chess.isCheckmate() ? "Mat" : chess.isDraw() ? "Durang" : chess.isCheck() ? "Shoh" : "Davom etmoqda"}</strong></div>
          <div><span>Navbat</span><strong>{chess.turn() === "w" ? "Oq donalar" : "Qora donalar"}</strong></div>
        </div>
      </aside>
      {restartPrompt && (
        <div className="modal-backdrop game-result-backdrop">
          <section className="game-result-dialog" role="dialog" aria-modal="true">
            <div className="game-result-heading">
              <h2>
                {restartPrompt === "new-game"
                  ? "Taslim bo‘lib, yangi partiya boshlaysizmi?"
                  : "Taslim bo‘lib, bosh sahifaga qaytasizmi?"}
              </h2>
              <p>Joriy partiyadagi yurishlar o‘chiriladi.</p>
            </div>
            <div className="game-result-actions">
              <Button className="wide-button" variant="secondary" onClick={() => setRestartPrompt(null)}>
                Davom ettirish
              </Button>
              <Button
                className="wide-button"
                onClick={() => {
                  if (restartPrompt === "home") {
                    setRestartPrompt(null);
                    router.push("/");
                  } else {
                    newGame();
                  }
                }}
              >
                {restartPrompt === "new-game" ? "Yangi partiya" : "Chiqish"}
              </Button>
            </div>
          </section>
        </div>
      )}
      {botResult && !resultDismissed && (
        <GameResultDialog
          title={botResult.title}
          opponent="Chessdosh bot"
          description={botResult.description}
          reviewError={reviewError}
          newGameLabel="Yangi partiya (Bot)"
          onHome={() => router.push("/")}
          onNewGame={newGame}
          onReview={openReview}
          onClose={() => setResultDismissed(true)}
        />
      )}
    </section>
  );
}

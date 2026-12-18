"use client";

import { Chess } from "chess.js";
import {
  ArrowRight, BookOpen, Check, ChevronRight, CircleHelp, Crown, Lock,
  RotateCcw, Sparkles, Target, Trophy, Zap,
} from "lucide-react";
import { useCallback, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import { learningLevels, type LearningItem } from "../../src/data/catalog";
import { useCatalog } from "../../src/data/use-catalog";
import { API_URL } from "../appearance";
import { ChessBoard, type BoardMove } from "../chess-board";
import { MiniBoard } from "./mini-board";

type Module = "academy" | "puzzles";

function storageKey(module: Module) {
  return `chessdosh.${module}.completed.v1`;
}

function subscribeProgress(module: Module, onChange: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey(module)) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(`chessdosh:${module}:progress`, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(`chessdosh:${module}:progress`, onChange);
  };
}

function progressSnapshot(module: Module) {
  try {
    return window.localStorage.getItem(storageKey(module)) ?? "[]";
  } catch {
    return "[]";
  }
}

function normalizeSan(move: string) {
  return move.replace(/[+#?!]/g, "");
}

function LessonDialog({ item, module, onClose, onComplete }: {
  item: LearningItem;
  module: Module;
  onClose: () => void;
  onComplete: (id: string) => void;
}) {
  const [chess, setChess] = useState(() => new Chess(item.fen));
  const [status, setStatus] = useState("");
  const [correct, setCorrect] = useState(false);

  const [checking, setChecking] = useState(false);
  async function makeMove(move: BoardMove) {
    if (checking || correct) return;
    const next = new Chess(chess.fen());
    const played = next.move(move);
    let matches = false;
    setChecking(true);
    try {
      if (module === "puzzles") {
        const response = await fetch(`${API_URL}/puzzles/${encodeURIComponent(item.id)}/solve`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ move: played.san }), signal: AbortSignal.timeout(7000),
        });
        if (!response.ok) throw new Error();
        matches = (await response.json()).correct === true;
      } else {
        matches = item.pgnMoves.some(answer => normalizeSan(played.san) === normalizeSan(answer));
      }
    } catch {
      setStatus("Yurishni tekshirib bo‘lmadi. Qayta urinib ko‘ring.");
      return;
    } finally { setChecking(false); }
    if (matches) {
      setChess(next);
      setCorrect(true);
      setStatus("Ajoyib yurish! Mashq bajarildi.");
      onComplete(item.id);
    } else {
      setStatus("Bu yurish qonuniy, lekin topshiriqdagi eng yaxshi yurish emas. Yana urinib ko‘ring.");
    }
  }

  function reset() {
    setChess(new Chess(item.fen));
    setCorrect(false);
    setStatus("");
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="lesson-dialog card" role="dialog" aria-modal="true" aria-labelledby="lesson-title">
        <button className="icon-button modal-close" aria-label="Yopish" onClick={onClose}>×</button>
        <div className="lesson-dialog-copy">
          <p className="eyebrow">{module === "academy" ? "AKADEMIYA DARSИ" : "TAKTIK MASALA"} · {String(item.order).padStart(2, "0")}</p>
          <h2 id="lesson-title">{item.title}</h2>
          <p className="muted">{item.description}</p>
          <div className="lesson-goal"><Target size={17} /><span>{module === "academy" ? "Taxtada eng yaxshi yurishni bajaring." : "Oq donalar bilan g‘alabali yurishni toping."}</span></div>
          <div className="lesson-status" role="status">{status || "Taxtadan yurish qiling. Xohlasangiz, donani bosib keyin katakni tanlang."}</div>
          <div className="lesson-dialog-actions">
            <button className="ui-button ui-button-secondary" onClick={reset}><RotateCcw size={15} /> Qayta boshlash</button>
            <button className="ui-button ui-button-primary" disabled={!correct} onClick={onClose}>Davom etish <ArrowRight size={15} /></button>
          </div>
        </div>
        <div className={`lesson-board-wrap${correct ? " completed" : ""}`}>
          <ChessBoard chess={chess} canMove={!correct && !chess.isGameOver() && chess.turn() === "w"} onMove={makeMove} />
          {correct && <div className="completion-burst" aria-hidden="true"><Sparkles size={42} /></div>}
        </div>
      </section>
    </div>
  );
}

export function LearningPath({ module }: { module: Module }) {
  const { items, error, loading } = useCatalog(module);
  const [activeLevelId, setActiveLevelId] = useState(learningLevels[0].id);
  const [selectedItem, setSelectedItem] = useState<LearningItem | null>(null);
  const [volatileProgress, setVolatileProgress] = useState<string[]>([]);
  const subscribe = useCallback((onChange: () => void) => subscribeProgress(module, onChange), [module]);
  const getSnapshot = useCallback(() => progressSnapshot(module), [module]);
  const rawProgress = useSyncExternalStore(
    subscribe,
    getSnapshot,
    () => "[]",
  );
  const storedProgress = useMemo(() => {
    try {
      const saved = JSON.parse(rawProgress) as unknown;
      return Array.isArray(saved) && saved.every((value) => typeof value === "string") ? saved as string[] : [];
    } catch {
      return [];
    }
  }, [rawProgress]);
  const completedIds = useMemo(() => [...new Set([...storedProgress, ...volatileProgress])], [storedProgress, volatileProgress]);

  const activeLevel = learningLevels.find((level) => level.id === activeLevelId) ?? learningLevels[0];
  const levelItems = items.filter((item) => item.levelId === activeLevel.id && item.isPublished);
  const totalCompleted = items.filter((item) => completedIds.includes(item.id)).length;
  const levelCompleted = levelItems.filter((item) => completedIds.includes(item.id)).length;
  const highestCompleted = Math.max(0, ...levelItems.filter((item) => completedIds.includes(item.id)).map((item) => item.order));
  const unlockedThrough = Math.max(3, highestCompleted + 1);

  function levelIsUnlocked(index: number) {
    if (index === 0) return true;
    return learningLevels.slice(0, index).every((level) =>
      items.filter((item) => item.levelId === level.id && item.isPublished).every((item) => completedIds.includes(item.id)),
    );
  }

  function completeItem(id: string) {
    const next = completedIds.includes(id) ? completedIds : [...completedIds, id];
    setVolatileProgress(next);
    try {
      window.localStorage.setItem(storageKey(module), JSON.stringify(next));
      window.dispatchEvent(new Event(`chessdosh:${module}:progress`));
    } catch { /* The in-memory progress remains available for this visit. */ }
  }

  const isPuzzles = module === "puzzles";
  return (
    <div className={`route-page learning-page ${isPuzzles ? "puzzles-page" : "academy-page"}`}>
      <section className="learning-hero">
        <div className="learning-hero-copy">
          <p className="eyebrow">{isPuzzles ? "TAKTIK MASHG‘ULOT" : "SHAXMAT AKADEMIYASI"}</p>
          <h1>{isPuzzles ? "Masalalarda fikrlashni charxlang" : "Bosqichma-bosqich kuchliroq o‘ynang"}</h1>
          <p>{isPuzzles ? "Taxtada eng yaxshi yurishni toping." : "Qisqa tushuntirishni o‘qing, so‘ng taxtada mashq qiling."}</p>
          <div className="learning-hero-meta"><span><BookOpen size={15} /> 5 bosqich</span><span><Target size={15} /> {items.length} mashq</span><span><Zap size={15} /> Interaktiv</span></div>
          {loading && <p role="status">Yuklanmoqda…</p>}
          {error && <p role="alert">Katalogni yuklab bo‘lmadi. API ulanishini tekshiring.</p>}
        </div>
        <div className="learning-hero-art" aria-hidden="true">
          <div className="orbit-ring" /><div className="orbit-ring ring-two" />
          <span className="learning-hero-piece"><Sparkles size={104} strokeWidth={1.25} /></span>
          <span className="hero-level-tag"><Trophy size={14} /> {isPuzzles ? "TAKTIKA" : "YANGI DARS"}</span>
          <span className="hero-spark spark-one"><Sparkles size={17} /></span><span className="hero-spark spark-two"><Sparkles size={12} /></span>
        </div>
      </section>

      <div className="learning-overview">
        <div className="card learning-progress-card">
          <div className="progress-ring" style={{ "--progress": `${Math.round((totalCompleted / items.length) * 100)}%` } as CSSProperties}>
            <span>{Math.round((totalCompleted / items.length) * 100)}<small>%</small></span>
          </div>
          <div><p className="eyebrow">UMUMIY NATIJA</p><strong>{totalCompleted} / 50 topshiriq</strong><small>Har bir kichik qadam katta mahoratga eltadi.</small></div>
          <div className="overview-divider" />
          <div className="overview-stat"><span>Faol bosqich</span><strong>{activeLevel.number} / 5</strong></div>
          <div className="overview-stat"><span>Bu bosqich</span><strong>{levelCompleted} / 10</strong></div>
        </div>
      </div>
      <p className="form-note" role="note">Mashqlar boshlang‘ich katalogdan olinadi; bajarilgan darslar hozircha faqat shu qurilmada saqlanadi.</p>

      <section className="level-roadmap">
        <div className="section-heading">
          <div><p className="eyebrow">SIZNING YO‘LINGIZ</p><h2>Mahorat bosqichlari</h2></div>
          <span className="muted">Darslar natijaga qarab ochiladi</span>
        </div>
        <div className="level-grid">
          {learningLevels.map((level, index) => {
            const unlocked = levelIsUnlocked(index);
            const done = items.filter((item) => item.levelId === level.id && item.isPublished && completedIds.includes(item.id)).length;
            return (
              <button key={level.id} className={`level-card ${level.accent}${activeLevel.id === level.id ? " active" : ""}${!unlocked ? " locked" : ""}`}
                onClick={() => unlocked && setActiveLevelId(level.id)} aria-pressed={activeLevel.id === level.id} disabled={!unlocked}>
                <span className="level-card-top"><span className="level-number">{String(level.number).padStart(2, "0")}</span>{unlocked ? <ChevronRight size={16} /> : <Lock size={15} />}</span>
                <strong>{level.title}</strong><small>{level.subtitle}</small>
                <div className="level-progress-track"><span style={{ width: `${done * 10}%` }} /></div>
                <span className="level-count">{done}/10 dars</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="lesson-section">
        <div className="lesson-section-heading">
          <div><p className="eyebrow">BOSQICH {activeLevel.number} · {activeLevel.title.toLocaleUpperCase("uz-UZ")}</p><h2>{activeLevel.subtitle}</h2></div>
          <span className="level-completion"><span>{levelCompleted}</span> / 10 bajarildi</span>
        </div>
        <div className="lesson-grid">
          {levelItems.map((item) => {
            const done = completedIds.includes(item.id);
            const locked = item.order > unlockedThrough;
            return (
              <article className={`lesson-card${done ? " done" : ""}${locked ? " locked" : ""}`} key={item.id}>
                <div className="lesson-card-visual">
                  <MiniBoard fen={item.fen} />
                  <span className={`lesson-node${done ? " complete" : ""}${locked ? " locked" : ""}`}>
                    {done ? <Check size={18} /> : locked ? <Lock size={15} /> : <span>{String(item.order).padStart(2, "0")}</span>}
                  </span>
                  {done && <span className="lesson-sparkle"><Sparkles size={16} /></span>}
                </div>
                <div className="lesson-card-body">
                  <div className="lesson-card-meta"><span>{isPuzzles ? `${item.rating} reyting` : `DARS ${String(item.order).padStart(2, "0")}`}</span><span>{item.order <= 3 ? "8 daqiqa" : "12 daqiqa"}</span></div>
                  <h3>{item.title}</h3>
                  <p>{item.description}</p>
                  <button className={`lesson-open${locked ? " disabled" : ""}`} disabled={locked} onClick={() => setSelectedItem(item)}>
                    {done ? "Qayta mashq qilish" : isPuzzles ? "Masalani yechish" : "Darsni boshlash"}
                    {locked ? <Lock size={14} /> : <ArrowRight size={15} />}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <aside className="coach-tip"><CircleHelp size={18} /><div><strong>Maslahat</strong><span>Shoshilmang: har bir yurishdan oldin raqibning tahdidini ham tekshirib chiqing.</span></div><Crown size={18} /></aside>
      {selectedItem && <LessonDialog key={selectedItem.id} item={selectedItem} module={module} onClose={() => setSelectedItem(null)} onComplete={completeItem} />}
    </div>
  );
}

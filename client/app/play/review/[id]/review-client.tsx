"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Chess, type Color } from "chess.js";
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, LoaderCircle, Pause, Play, Trophy } from "lucide-react";
import { ChessBoard } from "../../../chess-board";
import { parsePgn, reviewGame, type MoveGrade, type ReviewPly, type ReviewSummary } from "../../../game-review";
import { useAccount } from "../../../ui/ui-providers";
import { Button } from "../../../ui/button";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";
const gradeLabels = {
  brilliant: "Ajoyib",
  theory: "Nazariy",
  good: "Yaxshi",
  inaccuracy: "Noaniq",
  mistake: "Xato",
  blunder: "Qo‘pol xato",
} as const;
const gradeSymbols: Record<MoveGrade, string> = {
  brilliant: "!!",
  theory: "",
  good: "!",
  inaccuracy: "?!",
  mistake: "?",
  blunder: "??",
};

function MoveGradeMark({ grade }: { grade: MoveGrade }) {
  return <span className={`review-grade-mark grade-${grade}`} title={gradeLabels[grade]} aria-hidden="true">
    {grade === "theory" ? <BookOpen size={12} /> : gradeSymbols[grade]}
  </span>;
}

export default function ReviewClient({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const search = useSearchParams();
  const { account } = useAccount();
  const color: Color = search.get("color") === "b" ? "b" : "w";
  const [moves, setMoves] = useState<ReviewPly[]>([]);
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [progress, setProgress] = useState({ complete: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [ply, setPly] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        let text: string;
        if (id === "bot") {
          text = sessionStorage.getItem("chessdosh:local-review:bot") ?? "";
          if (!text) throw new Error("Bot partiyasining yozuvi topilmadi.");
        } else {
          if (!account) throw new Error("Onlayn partiyani ko‘rish uchun hisobga kiring.");
          const response = await fetch(`${API_URL}/games/${encodeURIComponent(id)}/pgn`, {
            headers: { Authorization: `Bearer ${account.accessToken}` },
            signal: controller.signal,
          });
          if (!response.ok) {
            const body = await response.json().catch(() => null) as { message?: string } | null;
            throw new Error(body?.message ?? "Partiya yozuvini yuklab bo‘lmadi.");
          }
          text = await response.text();
        }
        if (controller.signal.aborted) return;
        const parsed = parsePgn(text);
        setMoves(parsed);
        setLoading(false);
        setProgress({ complete: 0, total: parsed.filter((move) => move.color === color).length });
        const result = await reviewGame(parsed, color, (complete, total) => setProgress({ complete, total }), controller.signal);
        if (!controller.signal.aborted) setSummary(result);
      } catch (failure) {
        if (!controller.signal.aborted) {
          setLoading(false);
          setError(failure instanceof Error ? failure.message : "Partiya hisoboti tayyorlanmadi.");
        }
      }
    }
    void load();
    return () => controller.abort();
  }, [account, color, id]);

  useEffect(() => {
    if (!playing) return;
    if (ply >= moves.length) return;
    const timer = window.setTimeout(() => {
      const nextPly = Math.min(ply + 1, moves.length);
      setPly(nextPly);
      if (nextPly >= moves.length) setPlaying(false);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [moves.length, playing, ply]);

  const positions = useMemo(() => {
    const chess = new Chess();
    const result = [chess.fen()];
    for (const move of moves) {
      try {
        chess.move(move.san);
        result.push(chess.fen());
      } catch {
        break;
      }
    }
    return result;
  }, [moves]);
  const board = useMemo(() => new Chess(positions[Math.min(ply, positions.length - 1)]), [ply, positions]);
  const currentMove = moves[ply - 1];
  const analyzed = currentMove && summary?.moves.find((move) => move.before === currentMove.before);

  function goToPly(nextPly: number) {
    setPlaying(false);
    setPly(Math.max(0, Math.min(nextPly, moves.length)));
  }

  return (
    <main className="route-page review-page">
      <header className="review-page-heading">
        <Link href="/play" className="settings-back"><ArrowLeft size={17} /> O‘yinga qaytish</Link>
        <div><p className="eyebrow">O‘YIN TAHLILI</p><h1>Partiya hisoboti</h1></div>
        <span className="review-engine-badge"><Trophy size={15} /> Stockfish Lite</span>
      </header>
      {error && <p className="error review-error" role="alert">{error}</p>}
      {loading ? <div className="review-loading"><LoaderCircle size={22} /> Partiya yozuvi yuklanmoqda…</div> : moves.length === 0 && !error
        ? <p className="empty-state">Bu partiyada tahlil qiladigan yurishlar yo‘q.</p>
        : <div className="review-layout">
          <section className="review-board-panel">
            <ChessBoard chess={board} color={color} canMove={false} onMove={() => undefined} lastMove={currentMove}
              moveAnnotation={currentMove && analyzed ? {
                square: currentMove.to,
                grade: analyzed.grade,
                label: gradeLabels[analyzed.grade],
                mark: analyzed.grade === "theory" ? <BookOpen size={12} /> : gradeSymbols[analyzed.grade],
                key: `${currentMove.before}-${analyzed.grade}`,
              } : undefined} />
            <div className="review-board-controls">
              <Button className="review-nav-button" variant="secondary" aria-label="Birinchi pozitsiya" title="Birinchi pozitsiya"
                disabled={ply === 0} onClick={() => goToPly(0)}><ChevronsLeft size={17} /></Button>
              <Button className="review-nav-button" variant="secondary" aria-label="Oldingi yurish" title="Oldingi yurish"
                disabled={ply === 0} onClick={() => goToPly(ply - 1)}><ChevronLeft size={17} /></Button>
              <Button className="review-position-control" variant="secondary"
                aria-label={`Joriy pozitsiya ${ply} / ${moves.length}. ${playing ? "To‘xtatish" : "Avtomatik ijro"}`}
                title={playing ? "To‘xtatish" : "Yurishlarni ijro etish"}
                onClick={() => {
                  if (playing) setPlaying(false);
                  else {
                    if (ply >= moves.length) setPly(0);
                    setPlaying(true);
                  }
                }}>
                {playing ? <Pause size={15} /> : <Play size={15} />}
                <span>{ply} / {moves.length}</span>
              </Button>
              <Button className="review-nav-button" variant="secondary" aria-label="Keyingi yurish" title="Keyingi yurish"
                disabled={ply >= moves.length} onClick={() => goToPly(ply + 1)}><ChevronRight size={17} /></Button>
              <Button className="review-nav-button" variant="secondary" aria-label="Oxirgi pozitsiya" title="Oxirgi pozitsiya"
                disabled={ply >= moves.length} onClick={() => goToPly(moves.length)}><ChevronsRight size={17} /></Button>
            </div>
            {currentMove && <div className={`review-current-move ${analyzed?.grade ?? ""}`}>
              <strong>{currentMove.san}</strong>
              {analyzed
                ? <><MoveGradeMark grade={analyzed.grade} /><span>{gradeLabels[analyzed.grade]}</span></>
                : <span>Tahlil kutilmoqda</span>}
              {analyzed?.centipawnLoss != null && <small>{(analyzed.centipawnLoss / 100).toFixed(2)} piyoda qiymatida yo‘qotish</small>}
            </div>}
          </section>
          <aside className="review-details">
            <section className="review-summary-card">
              <div className="review-card-title"><div><p className="eyebrow">YURISHLAR SIFATI</p><h2>{summary ? "Tahlil yakunlandi" : "Dvigatel tahlili"}</h2></div>
                {!summary && !error && <LoaderCircle className="game-result-spinner" size={18} />}</div>
              <div className="review-stats-grid">
                <div className="blunder"><strong>{summary?.counts.blunder ?? "—"}</strong><span>Qo‘pol xato</span></div>
                <div className="brilliant"><strong>{summary?.counts.brilliant ?? "—"}</strong><span>Ajoyib</span></div>
                <div className="theory"><strong>{summary?.counts.theory ?? "—"}</strong><span>Nazariy</span></div>
                <div className="good"><strong>{summary?.counts.good ?? "—"}</strong><span>Yaxshi</span></div>
              </div>
              <p className="review-disclaimer">{summary ? "Dastlabki 10 yurishdagi eng yaxshi dvigatel yurishlari nazariy deb ko‘rsatiladi." : `${progress.complete}/${progress.total} yurish tahlil qilindi.`}</p>
            </section>
            <section className="review-move-list">
              <div className="review-card-title"><div><p className="eyebrow">PARTIYA YOZUVI</p><h2>Yurishlar</h2></div></div>
              <div className="review-move-grid">
                {Array.from({ length: Math.ceil(moves.length / 2) }, (_, row) => {
                  const firstIndex = row * 2;
                  return <div className="review-move-pair" key={row}>
                    <span className="review-move-number">{row + 1}.</span>
                    {[moves[firstIndex], moves[firstIndex + 1]].map((move, column) => {
                      if (!move) return <span className="review-move-empty" key={column} aria-hidden="true" />;
                      const index = firstIndex + column;
                      const grade = summary?.moves.find((item) => item.before === move.before)?.grade;
                      return <button type="button" className={`review-move-cell${ply === index + 1 ? " active" : ""}`}
                        key={`${move.before}-${index}`} onClick={() => goToPly(index + 1)}
                        aria-label={`${row + 1}${move.color === "w" ? "." : "…"} ${move.san}${grade ? `, ${gradeLabels[grade]}` : ""}`}>
                        <strong>{move.san}</strong>
                        {grade && <MoveGradeMark grade={grade} />}
                      </button>;
                    })}
                  </div>;
                })}
              </div>
            </section>
          </aside>
        </div>}
    </main>
  );
}

"use client";

import type { Chess, Color, Square } from "chess.js";
import { useTranslations } from "next-intl";
import { Chessboard, defaultPieces } from "react-chessboard";
import { useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Button } from "./ui/button";
import { boards, useAppearance, type Appearance } from "./appearance";

const promotions = ["q", "r", "b", "n"] as const;
const reducedMotion = "(prefers-reduced-motion: reduce)";
const isSquare = (value: string | null): value is Square => !!value && /^[a-h][1-8]$/.test(value);

function subscribeMotion(listener: () => void) {
  const query = window.matchMedia(reducedMotion);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

export type BoardMove = { from: Square; to: Square; promotion?: (typeof promotions)[number] };
type MoveAnnotation = { square: Square; grade: string; label: string; mark: ReactNode; key: string };

export function ChessBoard({ chess, onMove, canMove, color = "w", lastMove, preview, moveAnnotation, onPremove, premove }: {
  chess: Chess;
  onMove: (move: BoardMove) => void;
  canMove: boolean;
  color?: Color;
  lastMove?: { from: string; to: string } | null;
  preview?: Appearance;
  moveAnnotation?: MoveAnnotation;
  onPremove?: (move: BoardMove) => void;
  premove?: BoardMove | null;
}) {
  const saved = useAppearance();
  const appearance = preview ?? saved;
  const [light, dark] = boards[appearance.board];
  const t = useTranslations("board");
  const [selection, setSelection] = useState<{ fen: string; square: Square } | null>(null);
  const [promotion, setPromotion] = useState<{ fen: string; move: BoardMove } | null>(null);
  const reduce = useSyncExternalStore(subscribeMotion, () => window.matchMedia(reducedMotion).matches, () => false);
  const fen = chess.fen();
  const interactive = canMove || !!onPremove;
  const pendingPromotion = interactive && promotion?.fen === fen ? promotion.move : null;
  const canPlay = interactive && !pendingPromotion;
  const selected = canPlay && selection?.fen === fen ? selection.square : null;
  const legalSquares = new Set(selected && canMove ? chess.moves({ square: selected, verbose: true }).map(({ to }) => to) : []);
  const squareStyles: Record<string, CSSProperties> = {};

  if (lastMove && appearance.last) {
    for (const square of [lastMove.from, lastMove.to]) {
      squareStyles[square] = { backgroundImage: "linear-gradient(var(--hl-last-move), var(--hl-last-move))" };
    }
  }
  if (chess.isCheck()) {
    const king = chess.board().flat().find((piece) => piece?.type === "k" && piece.color === chess.turn());
    if (king) squareStyles[king.square] = { backgroundImage: "radial-gradient(var(--hl-check), transparent 78%)" };
  }
  if (selected) squareStyles[selected] = { ...squareStyles[selected], boxShadow: "inset 0 0 0 3px var(--accent)" };
  for (const square of legalSquares) {
    squareStyles[square] = { ...squareStyles[square], backgroundImage: "radial-gradient(circle, rgb(39 44 36 / 38%) 18%, transparent 20%)" };
  }
  if (premove) for (const square of [premove.from, premove.to]) {
    squareStyles[square] = { ...squareStyles[square], boxShadow: "inset 0 0 0 3px var(--info, #57a9ea)" };
  }

  function submit(move: BoardMove) {
    if (canMove) onMove(move);
    else onPremove?.(move);
  }

  function tryMove(from: Square, to: Square): boolean {
    if (!canPlay || chess.get(from)?.color !== color) return false;
    if (!canMove) {
      setSelection(null);
      if (from === to || chess.get(to)?.color === color) return false;
      if (chess.get(from)?.type === "p" && to[1] === (color === "w" ? "8" : "1")) {
        setPromotion({ fen, move: { from, to } });
      } else submit({ from, to });
      return false;
    }
    const move = chess.moves({ square: from, verbose: true }).find((candidate) => candidate.to === to);
    setSelection(null);
    if (!move) return false;
    if (move.promotion) {
      setPromotion({ fen, move: { from, to } });
      return false;
    }
    submit({ from, to });
    return true;
  }

  function chooseSquare(square: string) {
    if (!canPlay || appearance.motion === "drag" || !isSquare(square)) return;
    if (chess.get(square)?.color === color) {
      setSelection(selected === square ? null : { fen, square });
    } else if (selected) {
      tryMove(selected, square);
    }
  }

  return (
    <>
      <div className={appearance.coords === "outside" ? "board-outside" : undefined}>
      {appearance.coords === "outside" && <div className="board-ranks" aria-hidden="true">
        {(color === "w" ? "87654321" : "12345678").split("").map(rank => <span key={rank}>{rank}</span>)}
      </div>}
      <div className="board" data-pieces={appearance.pieces} aria-label={t("label")}>
        <Chessboard options={{
          position: fen,
          boardOrientation: color === "w" ? "white" : "black",
          pieces: defaultPieces,
          lightSquareStyle: { background: light },
          darkSquareStyle: { background: dark },
          lightSquareNotationStyle: { color: "var(--board-ink)" },
          darkSquareNotationStyle: { color: "var(--board-ink)" },
          dropSquareStyle: { outline: "2px solid var(--board-ink)", outlineOffset: "-2px" },
          showNotation: appearance.coords === "inside",
          allowDragging: canPlay && appearance.motion !== "click",
          allowDragOffBoard: false,
          allowDrawingArrows: false,
          dragActivationDistance: 5,
          showAnimations: !reduce,
          animationDurationInMs: 160,
          canDragPiece: ({ piece }) => canPlay && piece.pieceType.startsWith(color),
          onSquareClick: ({ square }) => chooseSquare(square),
          onPieceDrag: ({ square }) => { if (isSquare(square)) setSelection({ fen, square }); },
          onPieceDragCancel: () => setSelection(null),
          onPieceDrop: ({ sourceSquare, targetSquare }) => {
            if (isSquare(sourceSquare) && isSquare(targetSquare)) return tryMove(sourceSquare, targetSquare);
            setSelection(null);
            return false;
          },
          squareRenderer: ({ square, children }) => (
            <div className="board-square-content" style={squareStyles[square]}>
              {children}
              {appearance.legal && isSquare(square) && legalSquares.has(square) && <span className="board-legal" aria-hidden="true" />}
              {moveAnnotation?.square === square && <span key={moveAnnotation.key}
                className={`board-move-annotation grade-${moveAnnotation.grade}`}
                title={moveAnnotation.label} aria-label={`${moveAnnotation.label} bahosi`} role="img">
                {moveAnnotation.mark}
              </span>}
              {canPlay && appearance.motion !== "drag" && <button
                type="button"
                className="board-keyboard-target"
                aria-label={square}
                aria-pressed={selected === square}
                onClick={(event) => { event.stopPropagation(); chooseSquare(square); }}
              />}
            </div>
          ),
        }} />
      </div>
      {appearance.coords === "outside" && <div className="board-files" aria-hidden="true">
        {(color === "w" ? "abcdefgh" : "hgfedcba").split("").map(file => <span key={file}>{file}</span>)}
      </div>}
      </div>
      {pendingPromotion && (
        <div className="online-controls promotion-picker" aria-label={t("promotion")}>
          {promotions.map((piece) => <Button key={piece} onClick={() => {
            setPromotion(null);
            submit({ ...pendingPromotion, promotion: piece });
          }}>{t(piece)}</Button>)}
          <Button variant="secondary" onClick={() => setPromotion(null)}>{t("cancel")}</Button>
        </div>
      )}
    </>
  );
}

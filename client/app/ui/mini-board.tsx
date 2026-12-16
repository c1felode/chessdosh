import { Chess } from "chess.js";

const glyphs = {
  wk: "♔", wq: "♕", wr: "♖", wb: "♗", wn: "♘", wp: "♙",
  bk: "♚", bq: "♛", br: "♜", bb: "♝", bn: "♞", bp: "♟",
} as const;

export function MiniBoard({ fen }: { fen: string }) {
  const board = new Chess(fen).board();
  return (
    <div className="mini-board" aria-label="Yakuniy shaxmat pozitsiyasi">
      {board.flatMap((row, rowIndex) => row.map((piece, colIndex) => {
        const square = `${String.fromCharCode(97 + colIndex)}${8 - rowIndex}`;
        const key = piece ? `${piece.color}${piece.type}` as keyof typeof glyphs : null;
        return (
          <div className={(rowIndex + colIndex) % 2 === 0 ? "mini-square light" : "mini-square dark"} key={square}>
            {key && <span className={piece?.color === "w" ? "mini-piece white-piece" : "mini-piece"}>{glyphs[key]}</span>}
          </div>
        );
      }))}
    </div>
  );
}

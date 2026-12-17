import { Chess } from "chess.js";
import { defaultPieces } from "react-chessboard";

export function MiniBoard({ fen }: { fen: string }) {
  const board = new Chess(fen).board();
  return (
    <div className="mini-board" aria-label="Yakuniy shaxmat pozitsiyasi">
      {board.flatMap((row, rowIndex) => row.map((piece, colIndex) => {
        const square = `${String.fromCharCode(97 + colIndex)}${8 - rowIndex}`;
        const key = piece ? `${piece.color}${piece.type.toUpperCase()}` as keyof typeof defaultPieces : null;
        const Piece = key ? defaultPieces[key] : null;
        return (
          <div className={(rowIndex + colIndex) % 2 === 0 ? "mini-square light" : "mini-square dark"} key={square}>
            {Piece && <span className={piece?.color === "w" ? "mini-piece white-piece" : "mini-piece"}><Piece /></span>}
          </div>
        );
      }))}
    </div>
  );
}

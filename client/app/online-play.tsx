"use client";

import { Chess, type Color } from "chess.js";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { Activity, Circle, Copy, Search, ShieldCheck, Swords, UserRound, BookOpen } from "lucide-react";
import { ChessBoard } from "./chess-board";
import { ClockView } from "./clock-view";
import { Button } from "./ui/button";
import { GameResultDialog } from "./ui/game-result-dialog";
import { MatchFoundDialog } from "./ui/match-found-dialog";
import { pgnFromMoves } from "./game-review";

type Game = {
  id: string;
  status: "WAITING" | "ACTIVE" | "FINISHED";
  players: Record<Color, { id: string; username: string } | null>;
  fen: string;
  turn: Color;
  clocks: Record<Color, number>;
  clockRunning: boolean;
  serverTime: number;
  moves: string[];
  drawOfferedBy: Color | null;
  opening: { title: string };
  lastMove: { from: string; to: string } | null;
  result: string | null;
  ratingChanges?: Record<Color, { before: number; after: number }> | null;
  saveStatus?: "pending" | "saved" | "failed";
};
type Reply = { ok: true; game: Game } | { ok: false; error: { message: string } };

const controls = [
  { group: "BULLET", choices: [[60, 0, "1 min"], [60, 1, "1 | 1"]] },
  { group: "BLITS", choices: [[180, 0, "3 min"], [180, 2, "3 | 2"], [300, 0, "5 min"]] },
  { group: "RAPID", choices: [[600, 0, "10 min"], [900, 10, "15 | 10"]] },
];
const gameEvents = ["game:state", "game:move", "draw:offered", "game:over", "game:save-failed"] as const;

function inviteId(value: string) {
  const code = value.trim();
  try {
    return new URL(code).searchParams.get("game") ?? "";
  } catch {
    return code;
  }
}

export function OnlinePlay({ apiUrl, token, userId, initialGameId, autoSearch = false, initialControl, rating, modeSwitcher }: {
  apiUrl: string;
  token: string;
  userId: string;
  initialGameId: string | null;
  autoSearch?: boolean;
  initialControl?: string;
  rating?: number | null;
  modeSwitcher?: ReactNode;
}) {
  const router = useRouter();
  const socket = useRef<Socket | null>(null);
  const room = useRef(initialGameId);
  const [snapshot, setSnapshot] = useState<{ game: Game; at: number } | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [joinInput, setJoinInput] = useState("");
  const [control, setControl] = useState(initialControl ?? "180+0");
  const [searching, setSearching] = useState(false);
  const [resultDismissedFor, setResultDismissedFor] = useState<string | null>(null);
  const [matchFoundFor, setMatchFoundFor] = useState<string | null>(null);
  const autoStarted = useRef(false);

  const game = snapshot?.game;
  const chess = useMemo(() => new Chess(game?.fen), [game?.fen]);
  const side: Color = game?.players.b?.id === userId ? "b" : "w";

  const receive = useCallback((game: Game) => {
    if (game.id !== room.current) return;
    const at = performance.now();
    setSnapshot((current) => current?.game.id === game.id && current.game.serverTime > game.serverTime
      ? current : { game, at });
    const url = new URL(window.location.href);
    url.searchParams.set("game", game.id);
    setLink(url.href);
  }, []);

  const send = useCallback(async (connection: Socket, event: string, body: object) => {
    const reply: Reply = await connection.timeout(5000).emitWithAck(event, body);
    if (!reply.ok) throw new Error(reply.error.message);
    receive(reply.game);
  }, [receive]);

  useEffect(() => {
    const connection = io(apiUrl, { auth: { token } });
    socket.current = connection;
    connection.on("connect", () => {
      setConnected(true);
      setError("");
      if (room.current) void send(connection, "game:join", { gameId: room.current })
        .catch((failure: Error) => setError(failure.message));
    });
    connection.on("disconnect", () => setConnected(false));
    connection.on("connect_error", () => setError("O‘yin serveriga ulanib bo‘lmadi."));
    connection.on("queue:matched", (match: { gameId: string }) => {
      setSearching(false);
      setMatchFoundFor(match.gameId);
      if (room.current === match.gameId) return;
      room.current = match.gameId;
      void send(connection, "game:join", { gameId: match.gameId }).catch((failure: Error) => setError(failure.message));
    });
    connection.on("queue:left", () => {
      setSearching(false);
      setError("Navbatdan chiqdingiz.");
    });
    connection.on("game:saved", (game: Game) => {
      receive(game);
      window.dispatchEvent(new Event("chessdosh:ratings-updated"));
    });
    for (const event of gameEvents) connection.on(event, receive);
    return () => {
      socket.current = null;
      connection.disconnect();
    };
  }, [apiUrl, token, receive, send]);

  const run = useCallback(async (action: (connection: Socket) => Promise<void>) => {
    const connection = socket.current;
    if (!connection?.connected || busy) return;
    setBusy(true);
    setError("");
    try {
      await action(connection);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Операция не выполнена.");
    } finally {
      setBusy(false);
    }
  }, [busy]);

  const join = useCallback(async (connection: Socket, id: string) => {
    const previous = room.current;
    room.current = id;
    try {
      await send(connection, "game:join", { gameId: id });
      setJoinInput("");
      window.history.replaceState(null, "", `?game=${encodeURIComponent(id)}`);
    } catch (failure) {
      room.current = previous;
      throw failure;
    }
  }, [send]);

  function create() {
    void run(async (connection) => {
      const [base, inc] = control.split("+").map(Number);
      const response = await fetch(`${apiUrl}/games`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ base, inc }),
        signal: AbortSignal.timeout(7000),
      });
      const data = await response.json();
      if (!response.ok && response.status !== 409) throw new Error(data.message ?? "Xona yaratib bo‘lmadi.");
      const id = response.ok ? data.id : data.gameId;
      if (typeof id !== "string") throw new Error(data.message ?? "Xonani ochib bo‘lmadi.");
      if (response.ok) {
        room.current = id;
        receive(data as Game);
      }
      await join(connection, id);
    });
  }

  function gameAction(event: string, data = {}) {
    if (!game) return;
    void run((connection) => send(connection, event, { gameId: game.id, ...data }));
  }

  const canOpenRoom = connected && !busy && !searching && (!game || game.status === "FINISHED");
  const opponent = side === "w" ? "b" : "w";
  const playerWon = !!game && game.status === "FINISHED" &&
    ((side === "w" && game.result === "1-0") || (side === "b" && game.result === "0-1"));

  const startQueue = useCallback(async (connection: Socket) => {
    setMatchFoundFor(null);
    const [base, inc] = control.split("+").map(Number);
    const reply = await connection.timeout(5000).emitWithAck("queue:join", { base, inc }) as
      | { ok: true; queued: boolean; match?: { gameId: string; color: Color } }
      | { ok: false; error: { message: string } };
    if (!reply.ok) throw new Error(reply.error.message);
    setSearching(reply.queued);
    if (reply.match) {
      setMatchFoundFor(reply.match.gameId);
      if (room.current !== reply.match.gameId) {
        room.current = reply.match.gameId;
        await join(connection, reply.match.gameId);
      }
    }
  }, [control, join]);

  const leaveQueue = useCallback(async (connection: Socket) => {
    await connection.timeout(5000).emitWithAck("queue:leave");
    setSearching(false);
    setMatchFoundFor(null);
  }, []);

  useEffect(() => {
    if (!connected || !autoSearch || autoStarted.current || !socket.current || game) return;
    autoStarted.current = true;
    void run(startQueue);
  }, [autoSearch, connected, game, run, startQueue]);
  return (
    <section className="play-layout play-page-layout online-play" aria-label="Онлайн-партия">
      <div>
        <div className="board-player-card"><div className="avatar bot-avatar"><UserRound size={19} /></div><div><strong>{game?.players[opponent]?.username ?? "Raqib"}</strong><small>{game?.status === "ACTIVE" ? "Partiyada" : "Kutilmoqda"}</small></div></div>
        <ClockView name={game?.players[opponent]?.username ?? "Raqib"} remainingMs={game?.clocks[opponent]}
          receivedAt={snapshot?.at} active={!!game?.clockRunning && game.turn === opponent} />
        <ChessBoard key={game?.id} chess={chess} color={side} lastMove={game?.lastMove}
          canMove={connected && !busy && game?.status === "ACTIVE" && game.turn === side}
          onMove={(move) => gameAction("game:move", move)} />
        <ClockView name={game?.players[side]?.username ?? "Siz"} remainingMs={game?.clocks[side]}
          receivedAt={snapshot?.at} active={!!game?.clockRunning && game.turn === side} />
        <div className="board-player-card bottom-player"><div className="avatar player-avatar">{userId.slice(0, 1).toUpperCase()}</div><div><strong>Siz</strong><small>Oq donalar · {game?.opening.title ?? "Yangi partiya"}</small></div><span className="player-rating"><Activity size={14} /> {rating ?? "—"}</span></div>
      </div>
      <aside className="side-card online-panel">
        {modeSwitcher}
        <div className="panel-title-row"><div><p className="eyebrow">ONLAYN PARTIYA</p><h2>{game?.opening.title ?? "O‘yin sozlamalari"}</h2></div><span className={`connection-indicator${connected ? " connected" : ""}`}><Circle size={9} fill="currentColor" />{connected ? "Ulangan" : "Ulanmoqda"}</span></div>
        <p className="online-status" role="status">{searching ? "Sizga mos raqib qidirilmoqda…" : !connected ? "O‘yin serveriga ulanmoqda…" : game?.status === "WAITING" ? "Do‘stingiz xonaga qo‘shilishini kutyapmiz" : game?.status === "ACTIVE" ? (game.turn === side ? "Sizning navbatingiz" : "Raqib yurmoqda") : game ? `Partiya yakunlandi${game.result ? ` · ${game.result}` : ""}${game.saveStatus === "saved" ? " · Reyting saqlandi" : game.saveStatus === "failed" ? " · Reyting saqlanmadi" : ""}` : "Rejimni tanlang yoki do‘stingizga xona yarating."}</p>
        {error && <p className="error" role="alert">{error}</p>}
        {(!game || game.status === "FINISHED") && <>
          <div className="time-control-groups">
            {controls.map((group) => (
              <div className="time-control-group" key={group.group}>
                <p className="eyebrow">{group.group}</p>
                <div className="time-control-grid">
                  {group.choices.map(([base, inc, label]) => {
                    const value = `${base}+${inc}`;
                    return <button className={`time-control${control === value ? " active" : ""}`} key={value} disabled={searching || busy} onClick={() => setControl(value)}>{label}</button>;
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="online-actions">
            {searching ? (
              <Button className="wide-button" variant="secondary" disabled={!connected || busy} onClick={() => void run(leaveQueue)}><Search size={16} /> Qidiruvni to‘xtatish</Button>
            ) : (
              <Button className="wide-button" disabled={!connected || busy || !canOpenRoom} onClick={() => void run(startQueue)}><Search size={16} /> Raqib izlash</Button>
            )}
            <Button className="wide-button" variant="secondary" disabled={!canOpenRoom} onClick={create}><Swords size={16} /> Xona yaratish</Button>
          </div>
          <form className="online-panel" onSubmit={(event) => {
            event.preventDefault();
            const id = inviteId(joinInput);
            if (id) void run((connection) => join(connection, id));
          }}>
            <label htmlFor="join-room">Taklif kodi yoki havolasi</label>
            <input id="join-room" value={joinInput} onChange={(event) => setJoinInput(event.target.value)} required />
            <Button type="submit" variant="secondary" disabled={!canOpenRoom}><Copy size={15} /> Xonaga qo‘shilish</Button>
          </form>
        </>}
        {game?.status === "WAITING" && <>
          <label htmlFor="invite-link">Do‘stingizga taklif yuboring</label>
          <input id="invite-link" readOnly value={link} onFocus={(event) => event.target.select()} />
          <Button variant="secondary" disabled={!connected || busy} onClick={() => gameAction("game:resign")}>Xonani yopish</Button>
        </>}
        {game?.status === "ACTIVE" && <div className="online-controls">
          <Button variant="secondary" disabled={!connected || busy || game.drawOfferedBy === side}
            onClick={() => gameAction(game.drawOfferedBy === opponent ? "draw:accept" : "draw:offer")}>
            {game.drawOfferedBy === opponent ? "Durangni qabul qilish" : game.drawOfferedBy === side ? "Durang taklif qilindi" : "Durang taklif qilish"}
          </Button>
          <Button variant="secondary" disabled={!connected || busy} onClick={() => gameAction("game:resign")}>Taslim bo‘lish</Button>
        </div>}
        {game?.status === "FINISHED" && <Button variant="secondary" onClick={() => router.push(`/play/review/${game.id}?color=${side}`)}>
          <BookOpen size={16} /> Partiya hisoboti
        </Button>}
        <div className="pool-note"><ShieldCheck size={15} /><span>Bullet, Blits va Rapid reytinglari alohida hisoblanadi.</span></div>
      </aside>
      {playerWon && game && resultDismissedFor !== game.id && (
        <GameResultDialog
          title="G‘alaba!"
          opponent={game.players[opponent]?.username ?? "Raqib"}
          pgn={pgnFromMoves(game.moves, game.result ?? "*")}
          color={side}
          ratingChange={game.ratingChanges ? game.ratingChanges[side].after - game.ratingChanges[side].before : null}
          onReview={() => router.push(`/play/review/${game.id}?color=${side}`)}
          onClose={() => setResultDismissedFor(game.id)}
        />
      )}
      {game?.status === "ACTIVE" && matchFoundFor === game.id && (
        <MatchFoundDialog
          opponent={game.players[opponent]?.username ?? "Raqib"}
          onClose={() => setMatchFoundFor(null)}
        />
      )}
    </section>
  );
}

"use client";

import { Chess, type Color } from "chess.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { ChessBoard } from "./chess-board";
import { ClockView } from "./clock-view";
import { Button } from "./ui/button";

type Game = {
  id: string;
  status: "WAITING" | "ACTIVE" | "FINISHED";
  players: Record<Color, { id: string; username: string } | null>;
  fen: string;
  turn: Color;
  clocks: Record<Color, number>;
  clockRunning: boolean;
  serverTime: number;
  drawOfferedBy: Color | null;
  opening: { title: string };
  lastMove: { from: string; to: string } | null;
  result: string | null;
};
type Reply = { ok: true; game: Game } | { ok: false; error: { message: string } };

const controls = [[60, 0], [120, 1], [180, 0], [180, 2], [300, 0], [600, 0], [900, 10], [1800, 0]];
const gameEvents = ["game:state", "game:move", "draw:offered", "game:over"] as const;

function inviteId(value: string) {
  const code = value.trim();
  try {
    return new URL(code).searchParams.get("game") ?? "";
  } catch {
    return code;
  }
}

export function OnlinePlay({ apiUrl, token, userId, initialGameId, control, onControlChange }: {
  apiUrl: string;
  token: string;
  userId: string;
  initialGameId: string | null;
  control: string;
  onControlChange: (control: string) => void;
}) {
  const socket = useRef<Socket | null>(null);
  const room = useRef(initialGameId);
  const [snapshot, setSnapshot] = useState<{ game: Game; at: number } | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [joinInput, setJoinInput] = useState("");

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
    connection.on("connect_error", () => setError("Не удалось подключиться к серверу игры."));
    for (const event of gameEvents) connection.on(event, receive);
    return () => {
      socket.current = null;
      connection.disconnect();
    };
  }, [apiUrl, token, receive, send]);

  async function run(action: (connection: Socket) => Promise<void>) {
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
  }

  async function join(connection: Socket, id: string) {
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
  }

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
      if (!response.ok && response.status !== 409) throw new Error(data.message ?? "Не удалось создать комнату.");
      const id = response.ok ? data.id : data.gameId;
      if (typeof id !== "string") throw new Error(data.message ?? "Не удалось открыть комнату.");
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

  const canOpenRoom = connected && !busy && (!game || game.status === "FINISHED");
  const opponent = side === "w" ? "b" : "w";
  return (
    <section className="play-layout online-play" aria-label="Онлайн-партия">
      <div>
        <ClockView name={game?.players[opponent]?.username ?? "Соперник"} remainingMs={game?.clocks[opponent]}
          receivedAt={snapshot?.at} active={!!game?.clockRunning && game.turn === opponent} />
        <ChessBoard key={game?.id} chess={chess} color={side} lastMove={game?.lastMove}
          canMove={connected && !busy && game?.status === "ACTIVE" && game.turn === side}
          onMove={(move) => gameAction("game:move", move)} />
        <ClockView name={game?.players[side]?.username ?? "Вы"} remainingMs={game?.clocks[side]}
          receivedAt={snapshot?.at} active={!!game?.clockRunning && game.turn === side} />
      </div>
      <aside className="side-card online-panel">
        <h2>{game?.opening.title ?? "Онлайн-партия"}</h2>
        <p role="status">{!connected ? "Подключение к серверу…" : game?.status === "WAITING" ? "Ожидание соперника" : game?.status === "ACTIVE" ? (game.turn === side ? "Ваш ход" : "Ход соперника") : game ? `Партия завершена${game.result ? ` · ${game.result}` : ""}` : "Создайте комнату или войдите по ссылке."}</p>
        {error && <p className="error" role="alert">{error}</p>}
        {(!game || game.status === "FINISHED") && <>
          <label htmlFor="time-control">Контроль времени</label>
          <select id="time-control" value={control} onChange={(event) => onControlChange(event.target.value)}>
            {controls.map(([base, inc]) => <option key={`${base}+${inc}`} value={`${base}+${inc}`}>{base / 60}+{inc}</option>)}
          </select>
          <Button disabled={!canOpenRoom} onClick={create}>Создать комнату</Button>
          <form className="online-panel" onSubmit={(event) => {
            event.preventDefault();
            const id = inviteId(joinInput);
            if (id) void run((connection) => join(connection, id));
          }}>
            <label htmlFor="join-room">Ссылка или код комнаты</label>
            <input id="join-room" value={joinInput} onChange={(event) => setJoinInput(event.target.value)} required />
            <Button type="submit" variant="secondary" disabled={!canOpenRoom}>Войти в комнату</Button>
          </form>
        </>}
        {game?.status === "WAITING" && <>
          <label htmlFor="invite-link">Приглашение соперника</label>
          <input id="invite-link" readOnly value={link} onFocus={(event) => event.target.select()} />
          <Button variant="secondary" disabled={!connected || busy} onClick={() => gameAction("game:resign")}>Отменить комнату</Button>
        </>}
        {game?.status === "ACTIVE" && <div className="online-controls">
          <Button variant="secondary" disabled={!connected || busy || game.drawOfferedBy === side}
            onClick={() => gameAction(game.drawOfferedBy === opponent ? "draw:accept" : "draw:offer")}>
            {game.drawOfferedBy === opponent ? "Принять ничью" : game.drawOfferedBy === side ? "Ничья предложена" : "Предложить ничью"}
          </Button>
          <Button variant="secondary" disabled={!connected || busy} onClick={() => gameAction("game:resign")}>Сдаться</Button>
        </div>}
      </aside>
    </section>
  );
}

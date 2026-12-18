"use client";

import { Chess, type Color } from "chess.js";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Copy,
  Check,
  Search,
  ShieldCheck,
  Swords,
  UserRound,
  BookOpen,
  Plus,
  RotateCcw,
  SkipBack,
  ChevronLeft,
  ChevronRight,
  SkipForward,
  Share2,
  Zap,
  Flag,
  LogOut,
  Handshake,
  Home,
  Loader2,
} from "lucide-react";
import { ChessBoard, type BoardMove } from "./chess-board";
import { useRatings } from "./ui/use-ratings";
import { ClockView } from "./clock-view";
import { Button } from "./ui/button";
import { GameResultDialog } from "./ui/game-result-dialog";
import { MatchFoundDialog } from "./ui/match-found-dialog";

type Termination =
  | "checkmate"
  | "stalemate"
  | "draw"
  | "agreement"
  | "timeout"
  | "resign"
  | "cancelled"
  | "expired";

type Game = {
  id: string;
  control: { base: number; inc: number };
  status: "WAITING" | "ACTIVE" | "FINISHED";
  players: Record<Color, { id: string; username: string } | null>;
  ratings?: Record<Color, number | null>;
  fen: string;
  turn: Color;
  clocks: Record<Color, number>;
  clockRunning: boolean;
  serverTime: number;
  moves: string[];
  drawOfferedBy: Color | null;
  opening: { title: string; eco?: string | null; gambitName?: string | null; isGambit?: boolean };
  lastMove: { from: string; to: string } | null;
  result: string | null;
  termination?: Termination | null;
  ratingChanges?: Record<Color, { before: number; after: number }> | null;
  saveStatus?: "pending" | "saved" | "failed";
};

type Reply = { ok: true; game: Game } | { ok: false; error: { message: string } };

const controls = [
  {
    group: "BULLET",
    choices: [
      [60, 0, "1 min"],
      [120, 1, "2 | 1"],
    ],
  },
  {
    group: "BLITS",
    choices: [
      [180, 0, "3 min"],
      [180, 2, "3 | 2"],
      [300, 0, "5 min"],
    ],
  },
  {
    group: "RAPID",
    choices: [
      [600, 0, "10 min"],
      [900, 10, "15 | 10"],
    ],
  },
] as const;

const gameEvents = ["game:state", "game:move", "draw:offered", "game:over", "game:save-failed"] as const;

function inviteId(value: string) {
  const code = value.trim();
  try {
    return new URL(code).searchParams.get("game") ?? "";
  } catch {
    return code;
  }
}

export function OnlinePlay({
  apiUrl,
  token,
  userId,
  initialGameId,
  autoSearch = false,
  initialControl,
  rating,
}: {
  apiUrl: string;
  token: string;
  userId: string;
  initialGameId: string | null;
  autoSearch?: boolean;
  initialControl?: string;
  rating?: number | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const socket = useRef<Socket | null>(null);
  const room = useRef(initialGameId);
  const panelBodyRef = useRef<HTMLDivElement | null>(null);
  const autoStarted = useRef(false);
  const sideRef = useRef<Color>("w");

  const [snapshot, setSnapshot] = useState<{ game: Game; at: number } | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [premove, setPremove] = useState<{ id: string; move: BoardMove } | null>(null);
  const [error, setError] = useState("");
  const [drawNotice, setDrawNotice] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [joinInput, setJoinInput] = useState("");
  const [control, setControl] = useState(initialControl ?? "180+0");
  const [searching, setSearching] = useState(false);
  const [resultDismissedFor, setResultDismissedFor] = useState<string | null>(null);
  const [matchFoundFor, setMatchFoundFor] = useState<string | null>(null);
  const [moveIndex, setMoveIndex] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<"Yurishlar" | "Chat" | "Ma’lumot" | "Debyut">("Yurishlar");
  const [confirmAction, setConfirmAction] = useState<"new-game" | "home" | null>(null);

  const gameQuery = useQuery({
    queryKey: ["game", userId, initialGameId],
    enabled: !!initialGameId && !!token,
    queryFn: async ({ signal }) => {
      const response = await fetch(`${apiUrl}/games/${encodeURIComponent(initialGameId!)}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Partiya yuklanmadi.");
      return data as Game;
    },
  });

  const game = snapshot?.game ?? gameQuery.data;
  const { ratings } = useRatings();
  const chess = useMemo(() => new Chess(game?.fen), [game?.fen]);
  const side: Color = game?.players.b?.id === userId ? "b" : "w";
  const opponent: Color = side === "w" ? "b" : "w";

  useEffect(() => {
    sideRef.current = side;
  }, [side]);

  const category = game
    ? game.control.base >= 600
      ? "RAPID"
      : game.control.base <= 60
        ? "BULLET"
        : "BLITZ"
    : "BLITZ";
  const categoryLabel = category === "RAPID" ? "Rapid" : category === "BULLET" ? "Bullet" : "Blits";
  const myRating = ratings?.[category] ?? null;
  const playerRatings: Record<Color, number | null> = {
    w: game?.players.w?.id === userId ? myRating : game?.ratings?.w ?? null,
    b: game?.players.b?.id === userId ? myRating : game?.ratings?.b ?? null,
  };

  useEffect(() => {
    const panel = panelBodyRef.current;
    if (panel && activeTab === "Yurishlar" && moveIndex === null) {
      panel.scrollTop = panel.scrollHeight;
    }
  }, [game?.moves.length, moveIndex, activeTab]);

  const receive = useCallback(
    (incoming: Game) => {
      if (incoming.id !== room.current) return;
      const at = performance.now();
      setSnapshot((current) =>
        current?.game.id === incoming.id && current.game.serverTime > incoming.serverTime
          ? current
          : { game: incoming, at }
      );
      queryClient.setQueryData(["game", userId, incoming.id], incoming);
      const gameUrl = `${window.location.origin}/game/${encodeURIComponent(incoming.id)}`;
      setLink(gameUrl);
      if (window.location.pathname !== `/game/${encodeURIComponent(incoming.id)}`) {
        router.replace(`/game/${encodeURIComponent(incoming.id)}`);
      }
    },
    [queryClient, router, userId]
  );

  const send = useCallback(
    async (connection: Socket, event: string, body: object) => {
      const reply: Reply = await connection.timeout(5000).emitWithAck(event, body);
      if (!reply.ok) throw new Error(reply.error.message);
      receive(reply.game);
    },
    [receive]
  );

  const joinMutation = useMutation({
    mutationFn: async ({ connection, id }: { connection: Socket; id: string }) => {
      const reply: Reply = await connection.timeout(5000).emitWithAck("game:join", { gameId: id });
      if (!reply.ok) throw new Error(reply.error.message);
      receive(reply.game);
      return reply.game;
    },
  });

  const createMutation = useMutation({
    mutationFn: async ({ base, inc }: { base: number; inc: number }) => {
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
      return { id, game: response.ok ? (data as Game) : null };
    },
  });

  const queueMutation = useMutation({
    mutationFn: async ({ connection, base, inc }: { connection: Socket; base: number; inc: number }) => {
      const reply = (await connection.timeout(5000).emitWithAck("queue:join", { base, inc })) as
        | { ok: true; queued: boolean; match?: { gameId: string; color: Color } }
        | { ok: false; error: { message: string } };
      if (!reply.ok) throw new Error(reply.error.message);
      return reply;
    },
  });

  const gameActionMutation = useMutation({
    mutationFn: async ({ connection, event, body }: { connection: Socket; event: string; body: object }) => {
      const reply: Reply = await connection.timeout(5000).emitWithAck(event, body);
      if (!reply.ok) throw new Error(reply.error.message);
      receive(reply.game);
      return reply.game;
    },
  });

  useEffect(() => {
    const connection = io(apiUrl, { auth: { token } });
    socket.current = connection;
    connection.on("connect", () => {
      setConnected(true);
      setError("");
      if (room.current) {
        void send(connection, "game:join", { gameId: room.current }).catch((failure: Error) =>
          setError(failure.message)
        );
      }
    });
    connection.on("disconnect", () => {
      setConnected(false);
      setPremove(null);
    });
    connection.on("connect_error", () => setError("O‘yin serveriga ulanib bo‘lmadi."));
    connection.on("queue:matched", (match: { gameId: string }) => {
      setSearching(false);
      setMatchFoundFor(match.gameId);
      setMoveIndex(null);
      if (room.current === match.gameId) return;
      room.current = match.gameId;
      void send(connection, "game:join", { gameId: match.gameId }).catch((failure: Error) =>
        setError(failure.message)
      );
    });
    connection.on("queue:left", () => setSearching(false));
    connection.on("game:saved", (saved: Game) => {
      receive(saved);
      void queryClient.invalidateQueries({ queryKey: ["ratings", userId] });
    });
    connection.on("draw:declined", (payload: { game: Game; offeredBy: Color | null }) => {
      receive(payload.game);
      if (payload.offeredBy === sideRef.current) {
        setDrawNotice("Raqibingiz durang taklifini rad etdi.");
        window.setTimeout(() => setDrawNotice(""), 4000);
      }
    });
    for (const event of gameEvents) connection.on(event, receive);
    return () => {
      socket.current = null;
      connection.disconnect();
    };
  }, [apiUrl, token, receive, send, queryClient, userId]);

  const run = useCallback(
    async (action: (connection: Socket) => Promise<void>) => {
      const connection = socket.current;
      if (!connection?.connected || busy) return;
      setBusy(true);
      setError("");
      try {
        await action(connection);
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : "Amalni bajarib bo‘lmadi.");
      } finally {
        setBusy(false);
      }
    },
    [busy]
  );

  const join = useCallback(
    async (connection: Socket, id: string) => {
      const previous = room.current;
      room.current = id;
      setMoveIndex(null);
      try {
        await joinMutation.mutateAsync({ connection, id });
        setJoinInput("");
        router.push(`/game/${encodeURIComponent(id)}`);
      } catch (failure) {
        room.current = previous;
        throw failure;
      }
    },
    [joinMutation, router]
  );

  function create() {
    void run(async (connection) => {
      const [base, inc] = control.split("+").map(Number);
      const { id, game: createdGame } = await createMutation.mutateAsync({ base, inc });
      if (createdGame) {
        room.current = id;
        receive(createdGame);
      }
      router.push(`/game/${encodeURIComponent(id)}`);
      await join(connection, id);
    });
  }

  function gameAction(event: string, data = {}) {
    if (!game) return;
    void run(async (connection) => {
      await gameActionMutation.mutateAsync({ connection, event, body: { gameId: game.id, ...data } });
    });
  }

  const startQueue = useCallback(
    async (connection: Socket) => {
      setMatchFoundFor(null);
      const [base, inc] = control.split("+").map(Number);
      const reply = await queueMutation.mutateAsync({ connection, base, inc });
      setSearching(reply.queued);
      if (reply.match) {
        setMatchFoundFor(reply.match.gameId);
        if (room.current !== reply.match.gameId) {
          room.current = reply.match.gameId;
          await join(connection, reply.match.gameId);
        }
      }
    },
    [control, join, queueMutation]
  );

  const leaveQueue = useCallback(async (connection: Socket) => {
    await connection.timeout(5000).emitWithAck("queue:leave");
    setSearching(false);
    setMatchFoundFor(null);
  }, []);

  const handleConfirmResignAndLeave = useCallback(() => {
    const target = confirmAction;
    setConfirmAction(null);
    if (!game || game.status !== "ACTIVE") {
      router.push(target === "new-game" ? "/play" : "/");
      return;
    }
    void run(async (connection) => {
      await gameActionMutation.mutateAsync({
        connection,
        event: "game:resign",
        body: { gameId: game.id },
      });
      if (target === "new-game") {
        await startQueue(connection);
      } else {
        router.push("/");
      }
    });
  }, [confirmAction, game, gameActionMutation, router, run, startQueue]);

  const handleNewGameClick = () => {
    if (game?.status === "ACTIVE") {
      setConfirmAction("new-game");
    } else if (game?.status === "FINISHED") {
      void run(startQueue);
    } else {
      router.push("/play");
    }
  };

  const handleHomeClick = () => {
    if (game?.status === "ACTIVE") {
      setConfirmAction("home");
    } else {
      router.push("/");
    }
  };

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Havolani nusxalab bo‘lmadi.");
    }
  };

  const activePremove = connected && game?.status === "ACTIVE" && premove?.id === game.id ? premove : null;
  useEffect(() => {
    if (!activePremove || !game || game.turn !== side || busy) return;
    const timer = window.setTimeout(() => {
      setPremove(null);
      try {
        new Chess(game.fen).move(activePremove.move);
      } catch {
        setError("Oldindan tanlangan yurish yangi pozitsiyada mumkin emas.");
        return;
      }
      void run((connection) => send(connection, "game:move", { gameId: game.id, ...activePremove.move }));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activePremove, busy, game, run, send, side]);

  useEffect(() => {
    if (!connected || !autoSearch || autoStarted.current || !socket.current || game) return;
    autoStarted.current = true;
    void run(startQueue);
  }, [autoSearch, connected, game, run, startQueue]);

  const canOpenRoom = connected && !busy && !searching && (!game || game.status === "FINISHED");
  const isReviewing = moveIndex !== null;

  const reviewPosition = useMemo(() => {
    if (moveIndex === null || !game) return null;
    const position = new Chess();
    for (const san of game.moves.slice(0, moveIndex)) {
      try {
        position.move(san);
      } catch {
        break;
      }
    }
    return position;
  }, [game, moveIndex]);

  const groupedMoves = useMemo(() => {
    const position = new Chess();
    const pairs: { number: number; white?: string; black?: string }[] = [];
    for (const san of game?.moves ?? []) {
      const color = position.turn();
      try {
        position.move(san);
      } catch {
        break;
      }
      const number = Math.ceil(position.history().length / 2);
      if (color === "w") pairs.push({ number, white: san });
      else if (pairs.length) pairs[pairs.length - 1].black = san;
    }
    return pairs;
  }, [game?.moves]);

  const finishedOutcome = useMemo(() => {
    if (!game || game.status !== "FINISHED" || !game.result) return null;
    const opponentName = game.players[opponent]?.username ?? "Raqib";
    const isDraw = game.result === "1/2-1/2";
    const playerWon =
      (side === "w" && game.result === "1-0") || (side === "b" && game.result === "0-1");

    if (isDraw) {
      const description =
        game.termination === "stalemate"
          ? "Pat holati — durang."
          : game.termination === "agreement"
            ? "O‘zaro kelishuv bilan durang."
            : "Partiya durang bilan yakunlandi.";
      return { title: "Durang!", description };
    }

    if (playerWon) {
      const description =
        game.termination === "resign"
          ? `Raqibingiz (${opponentName}) taslim bo‘ldi.`
          : game.termination === "timeout"
            ? `Raqibingiz (${opponentName}) vaqti tugadi.`
            : `${opponentName} ustidan g‘alaba!`;
      return { title: "G‘alaba!", description };
    }

    const description =
      game.termination === "resign"
        ? "Siz taslim bo‘ldingiz."
        : game.termination === "timeout"
          ? "Vaqtingiz tugadi."
          : `${opponentName} g‘alaba qozondi.`;
    return { title: "Mag‘lubiyat", description };
  }, [game, opponent, side]);

  const statusText = searching
    ? "Raqib qidirilmoqda…"
    : !connected
      ? "Serverga ulanmoqda…"
      : game?.status === "ACTIVE"
        ? game.turn === side
          ? "Sizning navbatingiz"
          : "Raqib yurmoqda"
        : game?.status === "WAITING"
          ? "Raqib kutilmoqda…"
          : game?.status === "FINISHED" && game.termination === "resign"
            ? finishedOutcome?.title === "G‘alaba!"
              ? "Raqibingiz taslim bo‘ldi"
              : "Siz taslim bo‘ldingiz"
            : game
              ? `Natija: ${game.result ?? "—"}`
              : "O‘yin yarating yoki qo‘shiling";

  return (
    <section className="game-screen" aria-label="Onlayn partiya">
      {/* LEFT COLUMN */}
      <div className="game-board-column">
        <div className="game-player-card">
          <div className="game-player-left">
            <button
              type="button"
              className="icon-button"
              onClick={handleHomeClick}
              aria-label="Bosh sahifaga qaytish"
              title="Bosh sahifaga qaytish"
            >
              <Home size={18} />
            </button>
            <div className="avatar small bot-avatar">
              <UserRound size={17} />
            </div>
            <div className="game-player-name">
              <div className="game-player-title">
                <strong>{game?.players[opponent]?.username ?? "Raqib"}</strong>
                <span className="game-player-rating">
                  ({game?.ratingChanges?.[opponent]?.after ?? playerRatings[opponent] ?? "—"})
                </span>
              </div>
              <small>
                {game?.players[opponent] ? (connected ? "● Ulangan" : "○ Ulanmoqda") : "Kutilmoqda"}
              </small>
            </div>
          </div>
          <div className="game-player-clock">
            <ClockView
              name={game?.players[opponent]?.username ?? "Raqib"}
              remainingMs={game?.clocks[opponent]}
              receivedAt={snapshot?.at}
              active={!!game?.clockRunning && game.turn === opponent}
            />
          </div>
        </div>

        <div className="game-board-wrap">
          <ChessBoard
            key={game?.id}
            chess={reviewPosition ?? chess}
            color={side}
            lastMove={isReviewing ? null : game?.lastMove}
            canMove={!isReviewing && connected && !busy && game?.status === "ACTIVE" && game.turn === side}
            onMove={(move) => gameAction("game:move", move)}
            onPremove={
              !isReviewing && connected && !busy && game?.status === "ACTIVE" && game.turn !== side
                ? (move) => setPremove({ id: game.id, move })
                : undefined
            }
            premove={activePremove?.move}
          />
          {activePremove && (
            <Button
              variant="secondary"
              className="game-premove-bar"
              onClick={() => setPremove(null)}
            >
              {activePremove.move.from} → {activePremove.move.to} · Bekor qilish
            </Button>
          )}
        </div>

        <div className="game-player-card">
          <div className="game-player-left">
            <div className="avatar small player-avatar">{userId.slice(0, 1).toUpperCase()}</div>
            <div className="game-player-name">
              <div className="game-player-title">
                <strong>{game?.players[side]?.username ?? "Siz"}</strong>
                <span className="game-player-rating">
                  ({game?.ratingChanges?.[side]?.after ?? playerRatings[side] ?? rating ?? "—"})
                </span>
              </div>
              <small>{connected ? "● Ulangan" : "○ Ulanmoqda"}</small>
            </div>
          </div>
          <div className="game-player-clock">
            <ClockView
              name={game?.players[side]?.username ?? "Siz"}
              remainingMs={game?.clocks[side]}
              receivedAt={snapshot?.at}
              active={!!game?.clockRunning && game.turn === side}
            />
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN */}
      <aside className="game-right-panel">
        <div className="game-action-tabs">
          <button type="button" className="selected">
            <Zap size={16} />
            <span>Partiya</span>
          </button>
          <button type="button" onClick={handleNewGameClick}>
            <Plus size={16} />
            <span>Yangi o‘yin</span>
          </button>
          <button type="button" onClick={() => router.push("/play")}>
            <Swords size={16} />
            <span>Partiyalar</span>
          </button>
        </div>

        <div className="game-info-tabs">
          {(["Yurishlar", "Chat", "Ma’lumot", "Debyut"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              className={activeTab === tab ? "selected" : ""}
              onClick={() => setActiveTab(tab)}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="game-opening-bar">
          <div>
            <strong>{game?.opening.gambitName ?? game?.opening.title ?? "Erkin partiya"}</strong>
            {game?.opening.eco && <small>{game.opening.eco}</small>}
          </div>
          <span className={`game-live-badge${connected ? "" : " offline"}`}>
            <Activity size={11} />
            {connected ? "Live" : "Offline"}
          </span>
        </div>

        <div className="game-panel-body" ref={panelBodyRef}>
          {error && (
            <p className="error" role="alert" style={{ marginBottom: 10 }}>
              {error}
            </p>
          )}

          {activeTab === "Yurishlar" && (
            <div className="game-move-list" aria-label="Partiya yurishlari">
              {groupedMoves.length ? (
                <>
                  {groupedMoves.map((pair, index) => {
                    const whiteIdx = index * 2 + 1;
                    const blackIdx = index * 2 + 2;
                    return (
                      <div className="game-move-pair" key={pair.number}>
                        <span className="game-move-number">{pair.number}.</span>
                        <button
                          type="button"
                          className={moveIndex === whiteIdx ? "active" : ""}
                          onClick={() => setMoveIndex(whiteIdx)}
                        >
                          {pair.white}
                        </button>
                        {pair.black ? (
                          <button
                            type="button"
                            className={moveIndex === blackIdx ? "active" : ""}
                            onClick={() => setMoveIndex(blackIdx)}
                          >
                            {pair.black}
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>
                    );
                  })}
                </>
              ) : (
                <div className="game-empty-state">Yurishlar shu yerda ko‘rinadi</div>
              )}
            </div>
          )}

          {activeTab === "Chat" && (
            <div className="game-empty-state">Suhbat partiya davomida shu yerda ko‘rinadi</div>
          )}

          {activeTab === "Ma’lumot" && (
            <div className="game-info-card">
              <div className="game-info-row">
                <span>Holat</span>
                <strong>
                  {game?.status === "ACTIVE"
                    ? "Davom etmoqda"
                    : game?.status === "WAITING"
                      ? "Raqib kutilmoqda"
                      : game
                        ? `Natija ${game.result ?? "—"}`
                        : "Yangi"}
                </strong>
              </div>
              <div className="game-info-row">
                <span>Vaqt</span>
                <strong>
                  {game
                    ? `${game.control.base / 60} min + ${game.control.inc} s`
                    : control.replace("+", " + ")}
                </strong>
              </div>
              <div className="game-info-row">
                <span>Kategoriya</span>
                <strong>{categoryLabel}</strong>
              </div>
            </div>
          )}

          {activeTab === "Debyut" && (
            <div className="game-info-card">
              <strong>{game?.opening.title ?? "Erkin partiya"}</strong>
              <span className="muted">{game?.opening.eco ?? "Debyut kodi aniqlanmagan"}</span>
            </div>
          )}
        </div>

        <div className="game-move-navigation">
          <button
            type="button"
            disabled={!game?.moves.length}
            onClick={() => setMoveIndex(0)}
            aria-label="Birinchi yurish"
          >
            <SkipBack size={16} />
          </button>
          <button
            type="button"
            disabled={!game?.moves.length}
            onClick={() => setMoveIndex((v) => Math.max(0, (v ?? game?.moves.length ?? 0) - 1))}
            aria-label="Oldingi yurish"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => setMoveIndex(null)}
            aria-label="Hozirgi holat"
            style={{ color: isReviewing ? "#e4a449" : "var(--accent)" }}
          >
            <Activity size={16} />
          </button>
          <button
            type="button"
            disabled={!game?.moves.length}
            onClick={() =>
              setMoveIndex((v) => Math.min(game?.moves.length ?? 0, (v ?? game?.moves.length ?? 0) + 1))
            }
            aria-label="Keyingi yurish"
          >
            <ChevronRight size={18} />
          </button>
          <button
            type="button"
            disabled={!game?.moves.length}
            onClick={() => setMoveIndex(game?.moves.length ?? 0)}
            aria-label="Oxirgi yurish"
          >
            <SkipForward size={16} />
          </button>
        </div>

        {game?.status === "ACTIVE" && game.drawOfferedBy === opponent && (
          <div className="inline-notice" role="status" style={{ margin: "0 12px 8px" }}>
            <Handshake size={16} />
            <span>Raqibingiz durang taklif qildi</span>
            <div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
              <Button
                style={{ minHeight: 28, padding: "0 10px", fontSize: 11 }}
                disabled={!connected || busy}
                onClick={() => gameAction("draw:accept")}
              >
                Ha
              </Button>
              <Button
                variant="secondary"
                style={{ minHeight: 28, padding: "0 10px", fontSize: 11 }}
                disabled={!connected || busy}
                onClick={() => gameAction("draw:decline")}
              >
                Yo‘q
              </Button>
            </div>
          </div>
        )}

        {drawNotice && (
          <div className="inline-notice" role="status" style={{ margin: "0 12px 8px" }}>
            <Handshake size={16} />
            <span>{drawNotice}</span>
          </div>
        )}

        <div className="game-controls-area">
          {game?.status === "WAITING" && (
            <>
              <div className="game-invite-row">
                <input
                  id="invite-link"
                  aria-label="Taklif havolasi"
                  readOnly
                  value={link}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <Button variant="secondary" onClick={() => void copyText(link)}>
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                </Button>
              </div>
              <Button
                variant="secondary"
                className="wide-button"
                disabled={!connected || busy}
                onClick={() => gameAction("game:resign")}
              >
                <LogOut size={15} /> Xonani yopish
              </Button>
            </>
          )}

          {game?.status === "ACTIVE" && (
            <div className="game-bottom-actions">
              <Button
                variant="secondary"
                disabled={!connected || busy || game.drawOfferedBy === side}
                onClick={() => gameAction(game.drawOfferedBy === opponent ? "draw:accept" : "draw:offer")}
              >
                <Handshake size={15} />
                {game.drawOfferedBy === opponent
                  ? "Durang qabul"
                  : game.drawOfferedBy === side
                    ? "Taklif qilindi"
                    : "Durang"}
              </Button>
              <Button
                variant="secondary"
                disabled={!connected || busy}
                onClick={() => gameAction("game:resign")}
              >
                <Flag size={15} /> Taslim bo‘lish
              </Button>
            </div>
          )}

          {(!game || game.status === "FINISHED") && (
            <>
              {game?.status === "FINISHED" && (
                <div className="game-bottom-actions">
                  <Button disabled={!canOpenRoom} onClick={() => void run(startQueue)}>
                    <RotateCcw size={15} /> Yangi partiya ({categoryLabel})
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => router.push(`/play/review/${game.id}?color=${side}`)}
                  >
                    <BookOpen size={15} /> Tahlil qilish
                  </Button>
                </div>
              )}

              <div className="time-control-groups">
                {controls.map((group) => (
                  <div className="time-control-group" key={group.group}>
                    <p className="eyebrow">{group.group}</p>
                    <div className="time-control-grid">
                      {group.choices.map(([base, inc, label]) => {
                        const value = `${base}+${inc}`;
                        return (
                          <button
                            type="button"
                            className={`time-control${control === value ? " active" : ""}`}
                            key={value}
                            disabled={searching || busy}
                            onClick={() => setControl(value)}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="online-actions">
                {searching ? (
                  <Button
                    className="wide-button"
                    variant="secondary"
                    disabled={!connected || busy}
                    onClick={() => void run(leaveQueue)}
                  >
                    <Search size={15} /> To‘xtatish
                  </Button>
                ) : (
                  <Button
                    className="wide-button"
                    disabled={!canOpenRoom}
                    onClick={() => void run(startQueue)}
                  >
                    <Search size={15} /> Raqib izlash
                  </Button>
                )}
                <Button
                  className="wide-button"
                  variant="secondary"
                  disabled={!canOpenRoom}
                  onClick={create}
                >
                  <Swords size={15} /> Do‘st bilan
                </Button>
              </div>

              <form
                className="game-join-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const id = inviteId(joinInput);
                  if (id) void run((connection) => join(connection, id));
                }}
              >
                <input
                  aria-label="Taklif kodi yoki havolasi"
                  placeholder="Taklif kodi yoki havola"
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                />
                <Button type="submit" variant="secondary" disabled={!canOpenRoom || !joinInput.trim()}>
                  Qo‘shilish
                </Button>
              </form>
            </>
          )}
        </div>

        <div className="game-panel-footer">
          <div className="game-panel-footer-status">
            <ShieldCheck size={14} />
            <span role="status">{statusText}</span>
          </div>
          <button
            type="button"
            aria-label="Ulashish"
            onClick={() => void copyText(window.location.href)}
          >
            {copied ? <Check size={14} /> : <Share2 size={14} />}
          </button>
        </div>
      </aside>

      {confirmAction && (
        <div className="modal-backdrop game-result-backdrop">
          <section className="game-result-dialog" role="dialog" aria-modal="true" aria-labelledby="resign-confirm-title">
            <div className="game-result-heading">
              <h2 id="resign-confirm-title">
                {confirmAction === "new-game"
                  ? "Taslim bo‘lib, yangi partiya boshlaysizmi?"
                  : "Taslim bo‘lib, bosh sahifaga qaytasizmi?"}
              </h2>
              <p>Joriy partiya mag‘lubiyat sifatida yakunlanadi va raqibingizga taslim bo‘lganingiz haqida xabar boradi.</p>
            </div>
            <div className="game-result-actions">
              <Button className="wide-button" variant="secondary" onClick={() => setConfirmAction(null)}>
                Davom ettirish
              </Button>
              <Button className="wide-button" onClick={handleConfirmResignAndLeave}>
                Taslim bo‘lish va {confirmAction === "new-game" ? "yangi partiya" : "chiqish"}
              </Button>
            </div>
          </section>
        </div>
      )}

      {finishedOutcome && game && resultDismissedFor !== game.id && (
        <GameResultDialog
          title={finishedOutcome.title}
          opponent={game.players[opponent]?.username ?? "Raqib"}
          description={finishedOutcome.description}
          ratingChange={
            game.ratingChanges ? game.ratingChanges[side].after - game.ratingChanges[side].before : null
          }
          newGameLabel={`Yangi partiya (${categoryLabel})`}
          onHome={() => router.push("/")}
          onNewGame={() => {
            setResultDismissedFor(game.id);
            void run(startQueue);
          }}
          onReview={() => router.push(`/play/review/${game.id}?color=${side}`)}
          onClose={() => setResultDismissedFor(game.id)}
        />
      )}

      {searching && (
        <div className="modal-backdrop game-result-backdrop">
          <section
            className="game-result-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="searching-opponent-title"
          >
            <div className="game-result-heading">
              <Loader2 className="game-result-spinner" size={34} />
              <p className="eyebrow">QIDIRUV</p>
              <h2 id="searching-opponent-title">Raqib qidirilmoqda…</h2>
              <p>
                {categoryLabel} · {control.replace("+", " + ")}
              </p>
            </div>
            <div className="game-result-actions">
              <Button
                className="wide-button"
                variant="secondary"
                disabled={!connected || busy}
                onClick={() => void run(leaveQueue)}
              >
                Bekor qilish
              </Button>
            </div>
          </section>
        </div>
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

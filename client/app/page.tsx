"use client";

import { Chess, type Square } from "chess.js";
import { useEffect, useMemo, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";

type Tab = "play" | "academy" | "puzzles" | "leagues" | "friends";
type Account = { accessToken: string; user: { id: string; username: string; role: string } };
type Lesson = {
  id: string;
  level: number;
  title: Record<"ru" | "uz" | "en", string>;
  text: Record<"ru" | "uz" | "en", string>;
  fen: string;
  solution: string[];
};

const pieces: Record<string, string> = {
  wK: "♔", wQ: "♕", wR: "♖", wB: "♗", wN: "♘", wP: "♙",
  bK: "♚", bQ: "♛", bR: "♜", bB: "♝", bN: "♞", bP: "♟",
};

const skillByLevel = [0, 2, 4, 6, 8, 11, 14, 18];
const timeByLevel = [100, 150, 200, 300, 400, 600, 800, 1000];

export default function Home() {
  const [tab, setTab] = useState<Tab>("play");
  const [account, setAccount] = useState<Account | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  const [chess, setChess] = useState(() => new Chess());
  const [selected, setSelected] = useState<Square | null>(null);
  const [botLevel, setBotLevel] = useState(3);
  const [engineStatus, setEngineStatus] = useState("Stockfish loading...");

  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [puzzles, setPuzzles] = useState<Array<{ id: string; fen: string; rating: number }>>([]);
  const [leagues, setLeagues] = useState<Array<{ id: string; name: string; kind: string; status: string }>>([]);
  const [friends, setFriends] = useState<Array<{ id: string; username: string }>>([]);
  const [incoming, setIncoming] = useState<Array<{ id: string; user: { id: string; username: string } }>>([]);
  const [friendUsername, setFriendUsername] = useState("");

  const squares = useMemo(() => chess.board().flatMap((row, rowIndex) =>
    row.map((piece, colIndex) => ({
      square: `${"abcdefgh"[colIndex]}${8 - rowIndex}` as Square,
      piece,
    })),
  ), [chess]);

  useEffect(() => {
    if (tab === "academy") fetch(`${API_URL}/academy/lessons`).then((r) => r.json()).then(setLessons).catch(() => setLessons([]));
    if (tab === "puzzles") fetch(`${API_URL}/puzzles`).then((r) => r.json()).then(setPuzzles).catch(() => setPuzzles([]));
  }, [tab]);

  useEffect(() => {
    if (!account || tab !== "leagues") return;
    fetch(`${API_URL}/leagues`, { headers: { Authorization: `Bearer ${account.accessToken}` } })
      .then((r) => r.json())
      .then(setLeagues)
      .catch(() => setLeagues([]));
  }, [account, tab]);

  useEffect(() => {
    if (!account || tab !== "friends") return;
    const headers = { Authorization: `Bearer ${account.accessToken}` };
    Promise.all([
      fetch(`${API_URL}/friends`, { headers }).then((r) => r.json()),
      fetch(`${API_URL}/friends/incoming`, { headers }).then((r) => r.json()),
    ]).then(([friendRows, incomingRows]) => {
      setFriends(friendRows);
      setIncoming(incomingRows);
    }).catch(() => {
      setFriends([]);
      setIncoming([]);
    });
  }, [account, tab]);

  useEffect(() => {
    if (chess.turn() !== "b" || chess.isGameOver()) return;
    const worker = new Worker("/stockfish/stockfish-19-lite-single.js");
    worker.onmessage = (event) => {
      const line = String(event.data);
      if (line === "uciok") worker.postMessage("isready");
      if (line === "readyok") {
        setEngineStatus("Stockfish ready");
        worker.postMessage(`setoption name Skill Level value ${skillByLevel[botLevel - 1]}`);
        worker.postMessage(`position fen ${chess.fen()}`);
        worker.postMessage(`go movetime ${timeByLevel[botLevel - 1]}`);
      }
      if (line.startsWith("bestmove")) {
        const move = line.split(" ")[1];
        if (move && move !== "(none)") {
          const next = new Chess(chess.fen());
          try {
            next.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] as "q" | "r" | "b" | "n" | undefined });
            setChess(next);
          } catch {
            setEngineStatus("Could not apply Stockfish move");
          }
        }
        worker.terminate();
      }
    };
    worker.postMessage("uci");
    setEngineStatus("Stockfish thinking...");
    return () => worker.terminate();
  }, [chess, botLevel]);

  async function authenticate() {
    setAuthError("");
    const path = authMode === "login" ? "/auth/login" : "/auth/register";
    const body = authMode === "login"
      ? { username, password }
      : { username, password, name: username, role: "STUDENT", lang: "ru" };
    try {
      const response = await fetch(`${API_URL}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Authentication failed");
      setAccount(data);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Authentication failed");
    }
  }

  function squareClick(square: Square) {
    if (chess.turn() !== "w") return;
    if (!selected) {
      const piece = chess.get(square);
      if (piece?.color === "w") setSelected(square);
      return;
    }
    if (selected === square) {
      setSelected(null);
      return;
    }
    const next = new Chess(chess.fen());
    try {
      next.move({ from: selected, to: square, promotion: "q" });
      setChess(next);
      setSelected(null);
    } catch {
      const piece = chess.get(square);
      setSelected(piece?.color === "w" ? square : null);
    }
  }

  async function sendFriendRequest() {
    if (!account) return;
    await fetch(`${API_URL}/friends/request`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${account.accessToken}` },
      body: JSON.stringify({ username: friendUsername }),
    });
    setFriendUsername("");
  }

  async function acceptFriend(requesterId: string) {
    if (!account) return;
    await fetch(`${API_URL}/friends/${requesterId}/accept`, {
      method: "POST",
      headers: { Authorization: `Bearer ${account.accessToken}` },
    });
    setTab("friends");
  }

  if (!account) {
    return (
      <main className="auth-shell">
        <section className="auth-card">
          <div className="brand">Chessdosh</div>
          <h1>{authMode === "login" ? "Войти" : "Создать аккаунт"}</h1>
          <input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Ник" />
          <input value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Пароль" type="password" />
          {authError && <p className="error">{authError}</p>}
          <button onClick={authenticate}>{authMode === "login" ? "Войти" : "Регистрация"}</button>
          <button className="link-button" onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}>
            {authMode === "login" ? "Нет аккаунта? Зарегистрироваться" : "Уже есть аккаунт"}
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">Chessdosh</div>
        <nav>
          {(["play", "academy", "puzzles", "leagues", "friends"] as Tab[]).map((item) => (
            <button className={tab === item ? "active" : ""} key={item} onClick={() => setTab(item)}>
              {{ play: "Игра", academy: "Академия", puzzles: "Задачи", leagues: "Лиги", friends: "Друзья" }[item]}
            </button>
          ))}
        </nav>
        <button className="profile" onClick={() => setAccount(null)}>{account.user.username} · выход</button>
      </header>

      {tab === "play" && (
        <section className="play-layout">
          <div>
            <div className="engine-row">
              <strong>Уровень Stockfish</strong>
              <select value={botLevel} onChange={(event) => setBotLevel(Number(event.target.value))}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((level) => <option key={level} value={level}>{level}</option>)}
              </select>
              <span>{engineStatus}</span>
            </div>
            <div className="board" aria-label="Шахматная доска">
              {squares.map(({ square, piece }) => {
                const file = square.charCodeAt(0) - 97;
                const rank = Number(square[1]);
                const light = (file + rank) % 2 === 1;
                return (
                  <button
                    key={square}
                    className={`${light ? "light" : "dark"} ${selected === square ? "selected" : ""}`}
                    onClick={() => squareClick(square)}
                  >
                    {piece ? pieces[`${piece.color}${piece.type.toUpperCase()}`] : ""}
                  </button>
                );
              })}
            </div>
            <button className="new-game" onClick={() => { setChess(new Chess()); setSelected(null); }}>Новая партия</button>
          </div>
          <aside className="side-card">
            <h2>Партия</h2>
            <p>Ход: {chess.turn() === "w" ? "Белые" : "Чёрные"}</p>
            <p>{chess.isCheckmate() ? "Мат" : chess.isDraw() ? "Ничья" : chess.isCheck() ? "Шах" : "Идёт игра"}</p>
          </aside>
        </section>
      )}

      {tab === "academy" && (
        <section className="content-grid">
          {lessons.map((lesson) => (
            <article className="card" key={lesson.id}>
              <span>Уровень {lesson.level}</span>
              <h2>{lesson.title.ru}</h2>
              <p>{lesson.text.ru}</p>
              <button onClick={() => setChess(new Chess(lesson.fen))}>Открыть позицию</button>
            </article>
          ))}
        </section>
      )}

      {tab === "puzzles" && (
        <section className="content-grid">
          {puzzles.map((puzzle) => (
            <article className="card" key={puzzle.id}>
              <span>{puzzle.rating} рейтинг</span>
              <h2>Задача {puzzle.id}</h2>
              <button onClick={() => setChess(new Chess(puzzle.fen))}>Решать</button>
            </article>
          ))}
        </section>
      )}

      {tab === "leagues" && (
        <section className="content-grid">
          {leagues.map((league) => (
            <article className="card" key={league.id}>
              <span>{league.kind}</span>
              <h2>{league.name}</h2>
              <p>{league.status}</p>
            </article>
          ))}
          {!leagues.length && <article className="card"><h2>Активных лиг нет</h2></article>}
        </section>
      )}

      {tab === "friends" && (
        <section className="friends-layout">
          <article className="card">
            <h2>Добавить друга</h2>
            <input value={friendUsername} onChange={(event) => setFriendUsername(event.target.value)} placeholder="Ник друга" />
            <button onClick={sendFriendRequest}>Отправить заявку</button>
          </article>
          <article className="card">
            <h2>Входящие заявки</h2>
            {incoming.map((request) => (
              <button key={request.id} onClick={() => acceptFriend(request.user.id)}>{request.user.username} · принять</button>
            ))}
            {!incoming.length && <p>Заявок нет</p>}
          </article>
          <article className="card">
            <h2>Друзья</h2>
            {friends.map((friend) => <p key={friend.id}>{friend.username}</p>)}
            {!friends.length && <p>Список пуст</p>}
          </article>
        </section>
      )}
    </main>
  );
}

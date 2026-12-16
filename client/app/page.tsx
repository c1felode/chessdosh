"use client";

import { Chess } from "chess.js";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { ChessBoard, type BoardMove } from "./chess-board";
import { OnlinePlay } from "./online-play";
import { Button } from "./ui/button";
import { ThemeToggle } from "./ui/theme-toggle";
import { useAccount } from "./ui/ui-providers";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";

type Tab = "online" | "play" | "academy" | "puzzles" | "leagues" | "friends";
type Lesson = {
  id: string;
  level: number;
  title: Record<"ru" | "uz" | "en", string>;
  text: Record<"ru" | "uz" | "en", string>;
  fen: string;
  solution: string[];
}

const skillByLevel = [0, 2, 4, 6, 8, 11, 14, 18];
const timeByLevel = [100, 150, 200, 300, 400, 600, 800, 1000];

export default function Home() {
  const settings = useTranslations("settings");
  const [tab, setTab] = useState<Tab>("online");
  const { account, setAccount } = useAccount();
  const [initialGameId, setInitialGameId] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  const [chess, setChess] = useState(() => new Chess());
  const [botLevel, setBotLevel] = useState(3);
  const [engineStatus, setEngineStatus] = useState("Ваш ход");

  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [puzzles, setPuzzles] = useState<Array<{ id: string; fen: string; rating: number }>>([]);
  const [leagues, setLeagues] = useState<Array<{ id: string; name: string; kind: string; status: string }>>([]);
  const [friends, setFriends] = useState<Array<{ id: string; username: string }>>([]);
  const [incoming, setIncoming] = useState<Array<{ id: string; user: { id: string; username: string } }>>([]);
  const [friendUsername, setFriendUsername] = useState("");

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
        setEngineStatus("Stockfish думает…");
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
            setEngineStatus("Ваш ход");
          } catch {
            setEngineStatus("Could not apply Stockfish move");
          }
        }
        worker.terminate();
      }
    };
    worker.postMessage("uci");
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
      const invite = new URLSearchParams(window.location.search).get("game");
      setInitialGameId(invite);
      if (invite) setTab("online");
      setAccount(data);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Authentication failed");
    }
  }

  function moveAgainstBot(move: BoardMove) {
    const next = new Chess(chess.fen());
    next.move(move);
    setChess(next);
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
          <div className="auth-brand-row"><div className="brand">Chessdosh</div><ThemeToggle /></div>
          <h1>{authMode === "login" ? "Войти" : "Создать аккаунт"}</h1>
          <input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Ник" />
          <input value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Пароль" type="password" />
          {authError && <p className="error">{authError}</p>}
          <Button onClick={authenticate}>{authMode === "login" ? "Войти" : "Регистрация"}</Button>
          <Button variant="ghost" onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}>
            {authMode === "login" ? "Нет аккаунта? Зарегистрироваться" : "Уже есть аккаунт"}
          </Button>
          <Link href="/settings" className="ui-button ui-button-secondary">{settings("title")}</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">Chessdosh</div>
        <nav>
          {(["online", "play", "academy", "puzzles", "leagues", "friends"] as Tab[]).map((item) => (
            <button className={tab === item ? "active" : ""} key={item} onClick={() => setTab(item)}>
              {{ online: "Онлайн", play: "С ботом", academy: "Академия", puzzles: "Задачи", leagues: "Лиги", friends: "Друзья" }[item]}
            </button>
          ))}
        </nav>
        <ThemeToggle />
        <Link href="/settings" target="_blank" rel="noopener" className="ui-button ui-button-secondary">{settings("title")}</Link>
        <Button variant="ghost" className="profile" onClick={() => setAccount(null)}>{account.user.username} · выход</Button>
      </header>

      <div hidden={tab !== "online"}>
        <OnlinePlay apiUrl={API_URL} token={account.accessToken} userId={account.user.id} initialGameId={initialGameId} />
      </div>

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
            <ChessBoard chess={chess} canMove={chess.turn() === "w" && !chess.isGameOver()}
              onMove={moveAgainstBot} lastMove={chess.history({ verbose: true }).at(-1)} />
            <Button className="new-game" onClick={() => setChess(new Chess())}>Новая партия</Button>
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
              <Button onClick={() => setChess(new Chess(lesson.fen))}>Открыть позицию</Button>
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
              <Button onClick={() => setChess(new Chess(puzzle.fen))}>Решать</Button>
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
            <Button onClick={sendFriendRequest}>Отправить заявку</Button>
          </article>
          <article className="card">
            <h2>Входящие заявки</h2>
            {incoming.map((request) => (
              <Button key={request.id} variant="secondary" onClick={() => acceptFriend(request.user.id)}>{request.user.username} · принять</Button>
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

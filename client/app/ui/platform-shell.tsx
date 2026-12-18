"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import {
  ChevronDown, Crown, Eye, EyeOff, Gauge, GraduationCap, Home, LogIn, LogOut,
  Settings2, ShieldCheck, Sparkles, Swords, Trophy, Users, X,
} from "lucide-react";
import { useAccount } from "./ui-providers";
import { ThemeToggle } from "./theme-toggle";
import { Button } from "./button";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";

const navigation = [
  { href: "/", label: "Bosh sahifa", icon: Home, section: "MAYDON" },
  { href: "/play", label: "O‘ynash", icon: Swords, section: "MAYDON" },
  { href: "/academy", label: "Akademiya", icon: GraduationCap, section: "O‘RGANISH" },
  { href: "/puzzles", label: "Masalalar", icon: Sparkles, section: "O‘RGANISH" },
  { href: "/friends", label: "Do‘stlar", icon: Users, section: "JAMOA" },
  { href: "/leagues", label: "Ligalar", icon: Crown, section: "JAMOA" },
  { href: "/tournaments", label: "Turnirlar", icon: Trophy, section: "JAMOA" },
];

export function PlatformShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { account, setAccount, sessionWarning } = useAccount();
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [challenge, setChallenge] = useState<{ id: string; from: { username: string }; control: { base: number; inc: number } } | null>(null);
  const [challengeError, setChallengeError] = useState("");
  const [challengeBusy, setChallengeBusy] = useState(false);
  const challengeSocket = useRef<Socket | null>(null);
  const pathnameRef = useRef(pathname);
  const sections = [...new Set(navigation.map((item) => item.section))];

  useEffect(() => {
    if (!authOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAuthOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [authOpen]);

  useEffect(() => {
    pathnameRef.current = window.location.pathname;
  }, [pathname]);

  useEffect(() => {
    const openAuth = () => setAuthOpen(true);
    window.addEventListener("chessdosh:open-auth", openAuth);
    return () => window.removeEventListener("chessdosh:open-auth", openAuth);
  }, []);

  useEffect(() => {
    const playCreated = (event: Event) => {
      const detail = (event as CustomEvent<{ id: string }>).detail;
      if (detail?.id) router.push(`/game/${encodeURIComponent(detail.id)}`);
    };
    window.addEventListener("chessdosh:game-created", playCreated);
    return () => window.removeEventListener("chessdosh:game-created", playCreated);
  }, [router]);

  useEffect(() => {
    if (!account) return;
    const connection = io(API_URL, { auth: { token: account.accessToken } });
    challengeSocket.current = connection;
    connection.on("challenge:received", (incoming: { id: string; from: { username: string }; control: { base: number; inc: number } }) => {
      setChallenge(incoming);
      setChallengeError("");
    });
    connection.on("game:created", (game: { id: string }) => {
      const currentGameId = pathnameRef.current.startsWith("/game/") ? pathnameRef.current.slice("/game/".length) : null;
      if (currentGameId !== game.id) {
        router.push(`/game/${encodeURIComponent(game.id)}`);
      }
    });
    connection.on("connect_error", () => setChallengeError("Taklif serveriga ulanib bo‘lmadi."));
    return () => {
      challengeSocket.current = null;
      connection.disconnect();
    };
  }, [account, router]);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError("");

    const trimmedNickname = nickname.trim();
    if (authMode === "register" && password !== confirmPassword) {
      setAuthError("Parollar bir-biriga mos kelmadi.");
      return;
    }

    setAuthBusy(true);
    try {
      const path = authMode === "login" ? "/auth/login" : "/auth/register";
      const body = authMode === "login"
        ? { username: trimmedNickname, password }
        : { username: trimmedNickname, password, name: trimmedNickname, role: "STUDENT", lang: "uz" };
      const response = await fetch(`${API_URL}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? "Hisobga kirib bo‘lmadi.");
      setAccount(data);
      setAuthOpen(false);
      setPassword("");
      setConfirmPassword("");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Hisobga kirib bo‘lmadi.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function acceptChallenge() {
    const connection = challengeSocket.current;
    if (!challenge || !connection?.connected || challengeBusy) {
      setChallengeError("Taklif serveriga ulanib bo‘lmadi. Qayta urinib ko‘ring.");
      return;
    }
    setChallengeBusy(true);
    setChallengeError("");
    try {
      const reply = await connection.timeout(5000).emitWithAck("challenge:accept", { challengeId: challenge.id }) as
        | { ok: true; game: { id: string } }
        | { ok: false; error: { message: string } };
      if (!reply.ok) throw new Error(reply.error.message);
      setChallenge(null);
      router.push(`/game/${encodeURIComponent(reply.game.id)}`);
    } catch (error) {
      setChallengeError(error instanceof Error ? error.message : "Taklifni qabul qilib bo‘lmadi.");
    } finally {
      setChallengeBusy(false);
    }
  }

  const currentTitle = pathname.startsWith("/admin")
    ? "Admin panel"
    : navigation.find((item) => pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`)))?.label ?? "Maydon";

  return (
    <div className="platform-shell">
      <aside className="sidebar">
        <Link className="brand-lockup" href="/" aria-label="Chessdosh bosh sahifa">
          <span className="brand-mark"><span /></span>
          <span>chess<span>dosh</span></span>
        </Link>
        <div className="sidebar-scroll">
          {sections.map((section) => (
            <div className="nav-section" key={section}>
              <p className="eyebrow">{section}</p>
              {navigation.filter((item) => item.section === section).map(({ href, label, icon: Icon }) => {
                const active = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
                return (
                  <Link href={href} key={href} title={label} aria-label={label} className={`side-link${active ? " active" : ""}`}>
                    <Icon size={18} strokeWidth={2.2} />
                    <span>{label}</span>
                    {href === "/play" && <span className="nav-pulse" aria-label="jonli" />}
                  </Link>
                );
              })}
            </div>
          ))}
        </div>
        <div className="sidebar-bottom">
          {account?.user.role === "ADMIN" && (
            <Link
              className={`side-link${pathname === "/admin" || pathname.startsWith("/admin/") ? " active" : ""}`}
              href="/admin"
              title="Admin panel"
              aria-label="Admin panel"
            >
              <ShieldCheck size={18} />
              <span>Admin</span>
            </Link>
          )}
          <Link className="side-link" href="/settings"><Settings2 size={18} /><span>Sozlamalar</span></Link>
          <div className="sidebar-profile">
            <div className="avatar">{account?.user.username.slice(0, 1).toUpperCase() ?? "C"}</div>
            <div className="profile-copy">
              <strong>{account?.user.username ?? "Chessdosh"}</strong>
              <span>{account ? (account.user.role === "ADMIN" ? "Admin" : account.user.role === "TEACHER" ? "O‘qituvchi" : "O‘yinchi hisobi") : "O‘yinchi profili"}</span>
            </div>
            {account ? (
              <button className="icon-button" aria-label="Hisobdan chiqish" onClick={() => setAccount(null)}><LogOut size={17} /></button>
            ) : (
              <button className="icon-button" aria-label="Hisobga kirish" onClick={() => setAuthOpen(true)}><LogIn size={17} /></button>
            )}
          </div>
        </div>
      </aside>

      <div className="platform-main">
        <header className="topbar">
          <div className="breadcrumb">
            <span>CHESSDOSH</span><ChevronDown size={14} /><strong>{currentTitle}</strong>
          </div>
          <div className="topbar-tools">
            <ThemeToggle />
            {account ? (
              <div className="topbar-user"><span>{account.user.username}</span><div className="avatar small">{account.user.username.slice(0, 1).toUpperCase()}</div></div>
            ) : (
              <Button onClick={() => setAuthOpen(true)}><LogIn size={16} /> Kirish</Button>
            )}
          </div>
        </header>
        <main className="page-content">
          {sessionWarning && <p className="error session-warning" role="alert">{sessionWarning}</p>}
          {children}
        </main>
      </div>

      {authOpen && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setAuthOpen(false);
          }}
        >
          <section className="auth-modal card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
            <button className="icon-button modal-close" aria-label="Yopish" onClick={() => setAuthOpen(false)}>
              <X size={18} />
            </button>

            <div className="auth-symbol"><Gauge size={24} /></div>
            <p className="eyebrow">CHESSDOSH HISOBI</p>
            <h2 id="auth-title">{authMode === "login" ? "Xush kelibsiz" : "Hisob yaratish"}</h2>

            <div className="auth-tabs" role="tablist" aria-label="Kirish yoki ro‘yxatdan o‘tish">
              <button
                type="button"
                role="tab"
                aria-selected={authMode === "login"}
                className={`auth-tab${authMode === "login" ? " active" : ""}`}
                onClick={() => {
                  setAuthMode("login");
                  setAuthError("");
                  setConfirmPassword("");
                }}
              >
                Kirish
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMode === "register"}
                className={`auth-tab${authMode === "register" ? " active" : ""}`}
                onClick={() => {
                  setAuthMode("register");
                  setAuthError("");
                }}
              >
                Ro‘yxatdan o‘tish
              </button>
            </div>

            {authMode === "register" && (
              <p className="auth-hint">
                O‘qituvchi bo‘lib turnir tashkil qilish uchun oddiy ro‘yxatdan o‘ting — admin
                sizning nikingizga o‘qituvchi rolini beradi.
              </p>
            )}

            <form className="auth-form" onSubmit={authenticate}>
              <label>
                Nickname
                <input
                  autoFocus
                  autoComplete="username"
                  placeholder="Masalan: jasur_chess"
                  value={nickname}
                  onChange={(event) => setNickname(event.target.value)}
                  required
                />
              </label>

              <label>
                Parol
                <div className="password-field">
                  <input
                    autoComplete={authMode === "login" ? "current-password" : "new-password"}
                    type={showPassword ? "text" : "password"}
                    placeholder="Kamida 8 ta belgi"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    minLength={8}
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    aria-label={showPassword ? "Parolni yashirish" : "Parolni ko‘rsatish"}
                    onClick={() => setShowPassword((current) => !current)}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              {authMode === "register" && (
                <label>
                  Parolni tasdiqlang
                  <input
                    autoComplete="new-password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Parolni qayta kiriting"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                    minLength={8}
                  />
                </label>
              )}

              {authError && <p className="error" role="alert">{authError}</p>}

              <Button className="auth-submit" type="submit" disabled={authBusy}>
                {authBusy ? "Kuting..." : authMode === "login" ? "Kirish" : "Hisob yaratish"}
              </Button>
            </form>
          </section>
        </div>
      )}

      {challenge && (
        <div className="modal-backdrop" role="presentation">
          <section className="auth-modal card" role="dialog" aria-modal="true" aria-labelledby="challenge-title">
            <button className="icon-button modal-close" aria-label="Yopish" onClick={() => setChallenge(null)}><X size={18} /></button>
            <div className="auth-symbol"><Swords size={24} /></div>
            <p className="eyebrow">DO‘ST TAKLIFI</p>
            <h2 id="challenge-title">{challenge.from.username} sizni chaqiryapti</h2>
            <p className="muted">{challenge.control.base}+{challenge.control.inc} soniya · partiyani boshlash uchun taklifni qabul qiling.</p>
            {challengeError && <p className="error" role="alert">{challengeError}</p>}
            <Button className="wide-button" disabled={challengeBusy} onClick={() => void acceptChallenge()}>
              {challengeBusy ? "Ulanmoqda…" : "Partiyani qabul qilish"}
            </Button>
          </section>
        </div>
      )}
    </div>
  );
}
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  Bell, ChevronDown, Crown, Gauge, GraduationCap, Home, LogIn, LogOut,
  Search, Settings2, Shield, Sparkles, Swords, Users, X, Zap,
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
  { href: "/admin", label: "Boshqaruv", icon: Shield, section: "TIZIM" },
];

export function PlatformShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { account, setAccount } = useAccount();
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const sections = [...new Set(navigation.map((item) => item.section))];

  useEffect(() => {
    const openAuth = () => setAuthOpen(true);
    window.addEventListener("chessdosh:open-auth", openAuth);
    return () => window.removeEventListener("chessdosh:open-auth", openAuth);
  }, []);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError("");
    setAuthBusy(true);
    try {
      const path = authMode === "login" ? "/auth/login" : "/auth/register";
      const body = authMode === "login"
        ? { username, password }
        : { username, password, name: username, role: "STUDENT", lang: "uz" };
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
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Hisobga kirib bo‘lmadi.");
    } finally {
      setAuthBusy(false);
    }
  }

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
          <Link className="side-link" href="/settings"><Settings2 size={18} /><span>Sozlamalar</span></Link>
          <div className="sidebar-profile">
            <div className="avatar">{account?.user.username.slice(0, 1).toUpperCase() ?? "C"}</div>
            <div className="profile-copy">
              <strong>{account?.user.username ?? "Chessdosh"}</strong>
              <span>{account ? "800 reyting" : "O‘yinchi profili"}</span>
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
            <span>CHESSDOSH</span><ChevronDown size={14} /><strong>{navigation.find((item) => pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`)))?.label ?? "Maydon"}</strong>
          </div>
          <div className="topbar-tools">
            <label className="global-search">
              <Search size={16} />
              <input aria-label="Saytdan qidirish" placeholder="O‘yinchi yoki dars..." />
              <kbd>⌘ K</kbd>
            </label>
            <div className="streak-chip"><Zap size={16} fill="currentColor" /> 5 kun</div>
            <button className="icon-button notification-button" aria-label="Bildirishnomalar"><Bell size={18} /><i /></button>
            <ThemeToggle />
            {account ? (
              <div className="topbar-user"><span>{account.user.username}</span><div className="avatar small">{account.user.username.slice(0, 1).toUpperCase()}</div></div>
            ) : (
              <Button onClick={() => setAuthOpen(true)}><LogIn size={16} /> Kirish</Button>
            )}
          </div>
        </header>
        <main className="page-content">{children}</main>
      </div>

      {authOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setAuthOpen(false);
        }}>
          <section className="auth-modal card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
            <button className="icon-button modal-close" aria-label="Yopish" onClick={() => setAuthOpen(false)}><X size={18} /></button>
            <div className="auth-symbol"><Gauge size={24} /></div>
            <p className="eyebrow">CHESSDOSH HISOBI</p>
            <h2 id="auth-title">{authMode === "login" ? "Xush kelibsiz" : "O‘yinchi sifatida qo‘shiling"}</h2>
            <p className="muted">O‘yinlar, reyting va mashg‘ulotlar bir joyda saqlanadi.</p>
            <form className="auth-form" onSubmit={authenticate}>
              <label>Foydalanuvchi nomi<input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required /></label>
              <label>Parol<input autoComplete={authMode === "login" ? "current-password" : "new-password"} type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} /></label>
              {authError && <p className="error" role="alert">{authError}</p>}
              <Button type="submit" disabled={authBusy}>{authBusy ? "Kuting..." : authMode === "login" ? "Kirish" : "Hisob yaratish"}</Button>
            </form>
            <button className="text-button" onClick={() => setAuthMode(authMode === "login" ? "register" : "login")}>
              {authMode === "login" ? "Yangi hisob yaratish" : "Hisobingiz bormi? Kirish"}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowUp, Check, Clock3, Crown, Plus, School, Shield,
  Trophy, Users, X,
} from "lucide-react";
import { Button } from "../ui/button";
import { useAccount } from "../ui/ui-providers";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";
type League = { id: string; name: string; kind: "WEEKLY" | "MONTHLY_CLASS"; status: string; endsAt: string };
type LeagueEntry = { id: string; userId: string; rank: number; username: string; points: number; movement: "top" | "member" };
type ClassSummary = { id: string; name: string; code?: string; memberCount: number; teacher: { id: string } };
type Standing = { userId: string; username?: string; rank: number; points: number };

function mapStandings(rows: Standing[]): LeagueEntry[] {
  return rows.map((row) => ({
    id: row.userId,
    userId: row.userId,
    rank: row.rank,
    username: row.username ?? `O‘yinchi ${row.rank}`,
    points: row.points,
    movement: row.rank <= 3 ? "top" : "member",
  }));
}

function countdown(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${String(days).padStart(2, "0")} kun ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export default function LeaguesPage() {
  const { account } = useAccount();
  const [entries, setEntries] = useState<LeagueEntry[]>([]);
  const [activeLeague, setActiveLeague] = useState<League | null>(null);
  const [leagueId, setLeagueId] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [teacherMode, setTeacherMode] = useState(false);
  const [leagueName, setLeagueName] = useState("");
  const [classId, setClassId] = useState("");
  const [classes, setClasses] = useState<ClassSummary[]>([]);
  const [className, setClassName] = useState("");
  const [kind, setKind] = useState<"WEEKLY" | "MONTHLY_CLASS">("WEEKLY");
  const [clock, setClock] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const isLoaded = !!account && loadedUserId === account.user.id;
  const visibleEntries = useMemo(() => isLoaded ? entries : [], [entries, isLoaded]);
  const seasonEndsAt = activeLeague ? Date.parse(activeLeague.endsAt) : 0;
  const remaining = seasonEndsAt ? clock ? countdown(seasonEndsAt - clock) : "Hisoblanmoqda…" : "Faol liga yo‘q";

  useEffect(() => {
    let timer: number | undefined;
    const start = window.setTimeout(() => {
      setClock(Date.now());
      timer = window.setInterval(() => setClock(Date.now()), 60_000);
    }, 0);
    return () => {
      window.clearTimeout(start);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!account) return;
    const controller = new AbortController();
    const headers = { Authorization: `Bearer ${account.accessToken}` };
    void (async () => {
      try {
        const response = await fetch(`${API_URL}/leagues`, { headers, signal: controller.signal });
        if (!response.ok) throw new Error("Ligalarni yuklab bo‘lmadi.");
        const rows = await response.json() as League[];
        if (account.user.role === "TEACHER") {
          const classesResponse = await fetch(`${API_URL}/classes`, { headers, signal: controller.signal });
          if (!classesResponse.ok) throw new Error("Sinflarni yuklab bo‘lmadi.");
          const classRows = await classesResponse.json() as ClassSummary[];
          setClasses(classRows.filter((item) => item.teacher.id === account.user.id));
        }
        const active = rows.find((row) => row.status === "ACTIVE") ?? null;
        setActiveLeague(active);
        setLeagueId(active?.id ?? null);
        if (!active) {
          setEntries([]);
          setJoined(false);
          setLoadedUserId(account.user.id);
          setError("");
          return;
        }
        const standingsResponse = await fetch(`${API_URL}/leagues/${encodeURIComponent(active.id)}/standings`, {
          headers,
          signal: controller.signal,
        });
        if (!standingsResponse.ok) throw new Error("Liga jadvalini yuklab bo‘lmadi.");
        const standings = await standingsResponse.json() as Standing[];
        const nextEntries = mapStandings(standings);
        setEntries(nextEntries);
        setJoined(nextEntries.some((row) => row.userId === account.user.id));
        setLoadedUserId(account.user.id);
        setError("");
      } catch (failure) {
        if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Ligalarni yuklab bo‘lmadi.");
      }
    })();
    return () => controller.abort();
  }, [account]);

  const topThree = useMemo(() => visibleEntries.slice(0, 3), [visibleEntries]);

  async function createLeague(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!account) {
      window.dispatchEvent(new Event("chessdosh:open-auth"));
      return;
    }
    if (account.user.role !== "TEACHER") {
      setError("Liga yaratish uchun o‘qituvchi hisobi kerak.");
      return;
    }
    const now = new Date();
    const ends = new Date(now.getTime() + (kind === "WEEKLY" ? 7 : 30) * 24 * 60 * 60 * 1000);
    if (kind === "MONTHLY_CLASS" && !classId.trim()) {
      setError("Sinf ligasi yaratish uchun sinf ID sini kiriting.");
      return;
    }
    try {
      const response = await fetch(`${API_URL}/leagues`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${account.accessToken}` },
        body: JSON.stringify({
          name: leagueName.trim(),
          kind,
          ...(kind === "MONTHLY_CLASS" ? { classId: classId.trim() } : {}),
          startsAt: now.toISOString(),
          endsAt: ends.toISOString(),
        }),
        signal: AbortSignal.timeout(7000),
      });
      const data = await response.json() as League & { message?: string };
      if (!response.ok) throw new Error(data.message ?? "Ligani yaratib bo‘lmadi.");
      setActiveLeague(data);
      setLeagueId(data.id);
      setEntries([]);
      setJoined(false);
      setLoadedUserId(account.user.id);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Ligani yaratib bo‘lmadi.");
      return;
    }
    setLeagueName("");
    setClassId("");
    setNotice("Liga serverda yaratildi.");
  }

  async function createClass(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account || account.user.role !== "TEACHER") return;
    setError("");
    try {
      const response = await fetch(`${API_URL}/classes`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${account.accessToken}` },
        body: JSON.stringify({ name: className.trim() }),
        signal: AbortSignal.timeout(7000),
      });
      const data = await response.json() as ClassSummary & { message?: string };
      if (!response.ok) throw new Error(data.message ?? "Sinfni yaratib bo‘lmadi.");
      setClasses((current) => [data, ...current]);
      setClassId(data.id);
      setClassName("");
      setNotice(`“${data.name}” sinfi yaratildi${data.code ? ` · taklif kodi ${data.code}` : ""}.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Sinfni yaratib bo‘lmadi.");
    }
  }

  async function joinLeague() {
    if (!account) {
      window.dispatchEvent(new Event("chessdosh:open-auth"));
      return;
    }
    if (!leagueId) return;
    try {
      const response = await fetch(`${API_URL}/leagues/${encodeURIComponent(leagueId)}/join`, {
        method: "POST",
        headers: { Authorization: `Bearer ${account.accessToken}` },
        signal: AbortSignal.timeout(7000),
      });
      const data = await response.json() as { message?: string };
      if (!response.ok) throw new Error(data.message ?? "Ligaga qo‘shilib bo‘lmadi.");
      const standingsResponse = await fetch(`${API_URL}/leagues/${encodeURIComponent(leagueId)}/standings`, {
        headers: { Authorization: `Bearer ${account.accessToken}` },
        signal: AbortSignal.timeout(7000),
      });
      if (!standingsResponse.ok) throw new Error("Liga jadvalini yangilab bo‘lmadi.");
      const rows = await standingsResponse.json() as Standing[];
      setEntries(mapStandings(rows));
      setJoined(true);
      setNotice("Ligaga qo‘shildingiz. Natijalar partiyalar yakunlangach yangilanadi.");
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Ligaga qo‘shilib bo‘lmadi.");
    }
  }

  const teacherAvailable = account?.user.role === "TEACHER";
  return (
    <div className="route-page leagues-page">
      <section className="league-hero">
        <div className="league-hero-copy"><p className="eyebrow"><Crown size={14} /> LIGA</p><h1>Har bir partiya — <span>yuqoriga qadam.</span></h1><p>Faol ligaga qo‘shiling va yakunlangan partiyalaringiz natijalarini kuzating.</p><div className="league-hero-meta"><span><Users size={15} /> {isLoaded ? visibleEntries.length : "—"} ishtirokchi</span><span><Clock3 size={15} /> {remaining}</span></div></div>
        <div className="league-cup-art" aria-hidden="true"><div className="cup-glow" /><Crown size={92} strokeWidth={1.3} /><span>BRONZA</span><i className="cup-star star-left">✦</i><i className="cup-star star-right">✦</i></div>
      </section>

      <div className="league-content-grid">
        <main className="league-main">
          {account && activeLeague && (
          <section className="card active-league-card">
            <div className="active-league-header">
              <div className="league-medal"><Crown size={24} /></div>
              <div><p className="eyebrow">{activeLeague.kind === "WEEKLY" ? "HAFTALIK LIGA" : "SINF LIGASI"} · FAOL</p><h2>{activeLeague.name}</h2><p className="muted">Natijalar serverdagi yakunlangan partiyalardan olinadi.</p></div>
              <span className="active-status"><i /> Faol</span>
            </div>
            <div className="league-stat-strip">
              <div><span>Ishtirokchilar</span><strong>{isLoaded ? visibleEntries.length : "…"}</strong></div>
              <div><span>Yetakchi o‘rinlar</span><strong className="text-success">Top 3</strong></div>
              <div><span>Yakunlanishi</span><strong>{remaining}</strong></div>
            </div>
            <div className="league-action-row">
              <div className="xp-callout"><Shield size={16} /><span>Reyting va ochkolar serverda yangilanadi.</span></div>
              <Button onClick={() => void joinLeague()} disabled={joined || !isLoaded}>{joined ? <><Check size={16} /> Siz ligadasiz</> : "Ligaga qo‘shilish"}</Button>
            </div>
            {notice && <p className="inline-notice" role="status"><Check size={15} />{notice}<button className="icon-button" aria-label="Yopish" onClick={() => setNotice("")}><X size={14} /></button></p>}
            {error && <p className="error" role="alert">{error}</p>}
          </section>
          )}
          {account && !isLoaded && <p className="muted">Ligalar serverdan yuklanmoqda…</p>}
          {account && isLoaded && !activeLeague && <section className="card empty-state"><Crown size={21} /><strong>Hozircha faol liga yo‘q</strong><small>O‘qituvchi haftalik yoki sinf ligasini yaratgach, shu yerda ko‘rinadi.</small></section>}
          {!account && <section className="card signin-callout"><span className="callout-icon"><Crown size={18} /></span><div><strong>Ligalarni ko‘rish uchun kiring</strong><small>Faol ligalar va jadval serverdan yuklanadi.</small></div><Button onClick={() => window.dispatchEvent(new Event("chessdosh:open-auth"))}>Kirish</Button></section>}
          {error && <p className="error" role="alert">{error}</p>}

          <section className="card league-standings-card">
            <div className="section-heading"><div><p className="eyebrow">NATIJALAR</p><h2>{activeLeague ? `${activeLeague.name} jadvali` : "Liga jadvali"}</h2></div></div>
            <div className="standings-legend"><span><i className="promotion-dot" /> Top 3</span><span><i className="safe-dot" /> Ishtirokchi</span></div>
            <div className="league-table-wrap">
              <table className="league-table">
                <thead><tr><th>O‘RIN</th><th>O‘YINCHI</th><th>OCHKO</th><th>HOLAT</th></tr></thead>
                <tbody>{visibleEntries.map((entry) => (
                  <tr key={entry.id} className={entry.userId === account?.user.id ? "current-player" : ""}>
                    <td><span className={`rank-badge rank-${entry.rank}`}>{String(entry.rank).padStart(2, "0")}</span></td>
                    <td><div className="table-player"><span className="avatar tiny">{entry.username.slice(0, 1)}</span><strong>{entry.username}</strong>{entry.userId === account?.user.id && <span className="you-tag">SIZ</span>}</div></td>
                    <td><strong className="xp-number">{entry.points.toLocaleString("uz-UZ")}</strong></td>
                    <td><span className={`movement-badge ${entry.movement}`}>{entry.movement === "top" ? <><ArrowUp size={13} /> Top 3</> : <><Shield size={13} /> Ishtirokchi</>}</span></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {isLoaded && !visibleEntries.length && <div className="empty-state"><Users size={20} /><strong>Jadval hozircha bo‘sh</strong><small>Liga a’zolari qo‘shilgach natijalar shu yerda ko‘rinadi.</small></div>}
            <div className="standings-footer"><span>{isLoaded ? `${visibleEntries.length} ishtirokchi` : "Kirish talab qilinadi"}</span></div>
          </section>

          {teacherAvailable && (
            <section className="teacher-tools">
              <div className="teacher-tools-head"><div className="teacher-icon"><School size={19} /></div><div><p className="eyebrow">SINF VA MAKTABLAR UCHUN</p><h2>O‘qituvchi paneli</h2><p>O‘quvchilar uchun maxsus liga yarating va rivojlanishni kuzating.</p></div><button className={`teacher-toggle${teacherMode ? " on" : ""}`} onClick={() => setTeacherMode((current) => !current)} aria-pressed={teacherMode}><span />{teacherMode ? "Yoqilgan" : "Yopiq"}</button></div>
              {teacherMode && (
                <div className="teacher-panel">
                  <form className="teacher-form" onSubmit={(event) => void createClass(event)}>
                    <label>Yangi sinf<input value={className} onChange={(event) => setClassName(event.target.value)} placeholder="Masalan: 8-A sinf" required /></label>
                    <Button type="submit"><Plus size={16} /> Sinf yaratish</Button>
                  </form>
                  {!!classes.length && <div className="created-league-list"><h3>Sizning sinflaringiz</h3>{classes.map((item) => <div key={item.id}><span className="league-mini-icon"><School size={15} /></span><strong>{item.name}</strong><small>{item.memberCount} o‘quvchi{item.code ? ` · kod ${item.code}` : ""}</small><span className="active-status"><i /> Faol</span></div>)}</div>}
                  <form className="teacher-form" onSubmit={(event) => void createLeague(event)}>
                    <label>Liga nomi<input value={leagueName} onChange={(event) => setLeagueName(event.target.value)} placeholder="Masalan: 8-A sinf ligasi" required /></label>
                    <label>Format<select value={kind} onChange={(event) => setKind(event.target.value as "WEEKLY" | "MONTHLY_CLASS")}><option value="WEEKLY">Haftalik ochiq liga</option><option value="MONTHLY_CLASS">Sinf ligasi · 30 kun</option></select></label>
                    {kind === "MONTHLY_CLASS" && <label>Sinf<select value={classId} onChange={(event) => setClassId(event.target.value)} required><option value="">Sinfni tanlang</option>{classes.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>}
                    <Button type="submit"><Plus size={16} /> Ligani yaratish</Button>
                  </form>
                </div>
              )}
            </section>
          )}
          {account && !teacherAvailable && <p className="form-note">Sinf va haftalik ligalarni yaratish uchun o‘qituvchi hisobi kerak.</p>}
        </main>

        <aside className="league-rail">
          <section className="card podium-card">
            <div className="section-heading"><div><p className="eyebrow">BUGUNGI YETAKCHILAR</p><h2>Top o‘yinchilar</h2></div><Trophy size={18} className="text-accent" /></div>
            <div className="podium">
              {topThree.map((entry, index) => <div className={`podium-player place-${index + 1}`} key={entry.id}><span className="podium-crown">{index === 0 ? <Crown size={17} /> : null}</span><div className="avatar podium-avatar">{entry.username.slice(0, 1)}</div><strong>{entry.username}</strong><small>{entry.points.toLocaleString("uz-UZ")} ochko</small><span className="podium-bar">{index + 1}</span></div>)}
            </div>
            {!topThree.length && <div className="empty-state"><Users size={20} /><strong>Yetakchilar yo‘q</strong><small>Natijalar serverda mavjud bo‘lgach ko‘rinadi.</small></div>}
            <div className="rail-divider" /><div className="league-note"><Shield size={16} /><span>Jadval serverdan olinadi.</span></div>
          </section>
        </aside>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDown, ArrowRight, ArrowUp, BookOpen, Check, Clock3, Crown, Plus, School, Shield,
  Sparkles, Trophy, Users, X,
} from "lucide-react";
import { leagueStandings, type LeagueEntry } from "../../src/data/catalog";
import { Button } from "../ui/button";
import { useAccount } from "../ui/ui-providers";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";
const seasonEndsAt = Date.parse("2026-12-21T18:00:00+05:00");

type CreatedLeague = { id: string; name: string; kind: "WEEKLY" | "MONTHLY_CLASS"; members: number };

function countdown(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${String(days).padStart(2, "0")} kun ${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export default function LeaguesPage() {
  const { account } = useAccount();
  const [entries, setEntries] = useState<LeagueEntry[]>(leagueStandings);
  const [leagueId, setLeagueId] = useState<string | null>(null);
  const [joined, setJoined] = useState(false);
  const [teacherMode, setTeacherMode] = useState(false);
  const [createdLeagues, setCreatedLeagues] = useState<CreatedLeague[]>([]);
  const [leagueName, setLeagueName] = useState("");
  const [classId, setClassId] = useState("");
  const [kind, setKind] = useState<"WEEKLY" | "MONTHLY_CLASS">("WEEKLY");
  const [clock, setClock] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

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
    void fetch(`${API_URL}/leagues`, { headers: { Authorization: `Bearer ${account.accessToken}` } })
      .then(async (response) => {
        if (!response.ok) throw new Error("Ligalarni yuklab bo‘lmadi.");
        return response.json() as Promise<Array<{ id: string; name: string; status: string }>>;
      })
      .then(async (rows) => {
        const active = rows.find((row) => row.status === "ACTIVE");
        if (!active) return;
        setLeagueId(active.id);
        const response = await fetch(`${API_URL}/leagues/${encodeURIComponent(active.id)}/standings`, {
          headers: { Authorization: `Bearer ${account.accessToken}` },
        });
        if (!response.ok) throw new Error("Liga jadvalini yuklab bo‘lmadi.");
        const standings = await response.json() as Array<{ userId: string; username?: string; rank: number; points: number }>;
        if (standings.length) setEntries(standings.map((row) => ({
          id: row.userId,
          rank: row.rank,
          username: row.username ?? `O‘yinchi ${row.rank}`,
          rating: 800,
          points: row.points,
          movement: row.rank <= 3 ? "promotion" : row.rank > 8 ? "demotion" : "safe",
        })));
      })
      .catch((failure: Error) => setError(failure.message));
  }, [account]);

  const topThree = useMemo(() => entries.slice(0, 3), [entries]);

  async function createLeague(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const now = new Date();
    const ends = new Date(now.getTime() + (kind === "WEEKLY" ? 7 : 30) * 24 * 60 * 60 * 1000);
    if (kind === "MONTHLY_CLASS" && !classId.trim()) {
      setError("Sinf ligasi yaratish uchun sinf ID sini kiriting.");
      return;
    }
    let id = `demo-${Date.now()}`;
    if (account?.user.role === "TEACHER") {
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
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message ?? "Ligani yaratib bo‘lmadi.");
        id = data.id;
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : "Ligani yaratib bo‘lmadi.");
        return;
      }
    }
    setCreatedLeagues((current) => [{ id, name: leagueName.trim(), kind, members: 0 }, ...current]);
    setLeagueName("");
    setClassId("");
    setNotice(account?.user.role === "TEACHER" ? "Liga yaratildi va o‘quvchilar uchun tayyor." : "Demo ligasi yaratildi. Haqiqiy liga uchun o‘qituvchi hisobi kerak.");
  }

  async function joinLeague() {
    if (leagueId && account) {
      try {
        const response = await fetch(`${API_URL}/leagues/${encodeURIComponent(leagueId)}/join`, {
          method: "POST",
          headers: { Authorization: `Bearer ${account.accessToken}` },
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.message ?? "Ligaga qo‘shilib bo‘lmadi.");
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : "Ligaga qo‘shilib bo‘lmadi.");
        return;
      }
    }
    setJoined(true);
    setNotice("Bronza ligasiga qo‘shildingiz. O‘yinlaringizdan XP yig‘ing.");
  }

  const teacherAvailable = !account || account.user.role === "TEACHER";
  return (
    <div className="route-page leagues-page">
      <section className="league-hero">
        <div className="league-hero-copy"><p className="eyebrow"><Crown size={14} /> HAFTALIK MUSOBAQA</p><h1>Har bir partiya — <span>yuqoriga qadam.</span></h1><p>O‘ynab XP to‘plang, ligangizda ko‘tariling va do‘stlaringiz bilan raqobatlashing.</p><div className="league-hero-meta"><span><Users size={15} /> 42,890 o‘yinchi</span><span><Clock3 size={15} /> {countdown(seasonEndsAt - clock)} qoldi</span></div></div>
        <div className="league-cup-art" aria-hidden="true"><div className="cup-glow" /><Crown size={92} strokeWidth={1.3} /><span>BRONZA</span><i className="cup-star star-left">✦</i><i className="cup-star star-right">✦</i></div>
      </section>

      <div className="league-content-grid">
        <main className="league-main">
          <section className="card active-league-card">
            <div className="active-league-header">
              <div className="league-medal"><Crown size={24} /></div>
              <div><p className="eyebrow">1-DIVIZION · FAOL</p><h2>Bronza ligasi</h2><p className="muted">O‘yinlar yakuniga ko‘ra haftalik XP hisoblanadi.</p></div>
              <span className="active-status"><i /> Faol</span>
            </div>
            <div className="league-stat-strip">
              <div><span>Ishtirokchilar</span><strong>28 <small>/ 50</small></strong></div>
              <div><span>Ko‘tarilish zonasi</span><strong className="text-success">Top 3</strong></div>
              <div><span>Hafta yakuni</span><strong>{countdown(seasonEndsAt - clock)}</strong></div>
            </div>
            <div className="league-action-row">
              <div className="xp-callout"><Sparkles size={16} /><span>Har g‘alaba uchun <strong>+100 XP</strong></span></div>
              <Button onClick={() => void joinLeague()} disabled={joined}>{joined ? <><Check size={16} /> Siz ligadasiz</> : "Ligaga qo‘shilish"}</Button>
            </div>
            {notice && <p className="inline-notice" role="status"><Check size={15} />{notice}<button className="icon-button" aria-label="Yopish" onClick={() => setNotice("")}><X size={14} /></button></p>}
            {error && <p className="error" role="alert">{error}</p>}
          </section>

          <section className="card league-standings-card">
            <div className="section-heading"><div><p className="eyebrow">HAFTALIK NATIJALAR</p><h2>Bronza ligasi jadvali</h2></div><button className="table-filter">Bu hafta <ArrowRight size={14} /></button></div>
            <div className="standings-legend"><span><i className="promotion-dot" /> Ko‘tarilish</span><span><i className="safe-dot" /> Barqaror</span><span><i className="demotion-dot" /> Quyi liga xavfi</span></div>
            <div className="league-table-wrap">
              <table className="league-table">
                <thead><tr><th>O‘RIN</th><th>O‘YINCHI</th><th>REYTING</th><th>HAFTALIK XP</th><th>HOLAT</th></tr></thead>
                <tbody>{entries.map((entry) => (
                  <tr key={entry.id} className={entry.username === "ChessDosh" ? "current-player" : ""}>
                    <td><span className={`rank-badge rank-${entry.rank}`}>{String(entry.rank).padStart(2, "0")}</span></td>
                    <td><div className="table-player"><span className="avatar tiny">{entry.username.slice(0, 1)}</span><strong>{entry.username}</strong>{entry.username === "ChessDosh" && <span className="you-tag">SIZ</span>}</div></td>
                    <td>{entry.rating}</td><td><strong className="xp-number">{entry.points.toLocaleString("uz-UZ")}</strong></td>
                    <td><span className={`movement-badge ${entry.movement}`}>{entry.movement === "promotion" ? <><ArrowUp size={13} /> Ko‘tarilish</> : entry.movement === "demotion" ? <><ArrowDown size={13} /> Xavf zonasi</> : <><Shield size={13} /> Barqaror</>}</span></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
            <div className="standings-footer"><span>Ko‘rsatilmoqda 1–{entries.length} / {entries.length} o‘yinchi</span><button className="text-button">Batafsil <ArrowRight size={14} /></button></div>
          </section>

          {teacherAvailable && (
            <section className="teacher-tools">
              <div className="teacher-tools-head"><div className="teacher-icon"><School size={19} /></div><div><p className="eyebrow">SINF VA MAKTABLAR UCHUN</p><h2>O‘qituvchi paneli</h2><p>O‘quvchilar uchun maxsus liga yarating va rivojlanishni kuzating.</p></div><button className={`teacher-toggle${teacherMode ? " on" : ""}`} onClick={() => setTeacherMode((current) => !current)} aria-pressed={teacherMode}><span />{teacherMode ? "Yoqilgan" : "Yopiq"}</button></div>
              {teacherMode && (
                <div className="teacher-panel">
                  <form className="teacher-form" onSubmit={(event) => void createLeague(event)}>
                    <label>Liga nomi<input value={leagueName} onChange={(event) => setLeagueName(event.target.value)} placeholder="Masalan: 8-A sinf ligasi" required /></label>
                    <label>Format<select value={kind} onChange={(event) => setKind(event.target.value as "WEEKLY" | "MONTHLY_CLASS")}><option value="WEEKLY">Haftalik ochiq liga</option><option value="MONTHLY_CLASS">Sinf ligasi · 30 kun</option></select></label>
                    {kind === "MONTHLY_CLASS" && <label>Sinf ID<input value={classId} onChange={(event) => setClassId(event.target.value)} placeholder="Sinf kodini kiriting" required /></label>}
                    <Button type="submit"><Plus size={16} /> Ligani yaratish</Button>
                  </form>
                  {!!createdLeagues.length && <div className="created-league-list"><h3>Siz yaratgan ligalar</h3>{createdLeagues.map((league) => <div key={league.id}><span className="league-mini-icon"><BookOpen size={15} /></span><strong>{league.name}</strong><small>{league.kind === "WEEKLY" ? "Haftalik" : "Sinf ligasi"} · {league.members} o‘quvchi</small><span className="active-status"><i /> Faol</span></div>)}</div>}
                </div>
              )}
              {account && account.user.role !== "TEACHER" && <p className="form-note">Ligalar yaratish uchun o‘qituvchi hisobi bilan kiring.</p>}
            </section>
          )}
        </main>

        <aside className="league-rail">
          <section className="card podium-card">
            <div className="section-heading"><div><p className="eyebrow">BUGUNGI YETAKCHILAR</p><h2>Top o‘yinchilar</h2></div><Trophy size={18} className="text-accent" /></div>
            <div className="podium">
              {topThree.map((entry, index) => <div className={`podium-player place-${index + 1}`} key={entry.id}><span className="podium-crown">{index === 0 ? <Crown size={17} /> : null}</span><div className="avatar podium-avatar">{entry.username.slice(0, 1)}</div><strong>{entry.username}</strong><small>{entry.points.toLocaleString("uz-UZ")} XP</small><span className="podium-bar">{index + 1}</span></div>)}
            </div>
            <div className="rail-divider" /><div className="league-note"><Shield size={16} /><span>Ushbu jadval har bir yakunlangan partiyadan keyin yangilanadi.</span></div>
          </section>
          <section className="league-next-card"><div className="next-card-icon"><Crown size={20} /></div><p className="eyebrow">KEYINGI BOSQICH</p><h3>Kumush liga</h3><p>Keyingi haftada yuqori 3 o‘yinchi yangi divizionga ko‘tariladi.</p><div className="progress-track"><span style={{ width: "68%" }} /></div><small>2 o‘rin qoldi · XP yig‘ishda davom eting</small></section>
        </aside>
      </div>
    </div>
  );
}

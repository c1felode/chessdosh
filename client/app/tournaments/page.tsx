"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowRight, Check, Clock3, Plus, RefreshCw, School, Shield,
  Swords, Trophy, Users, X,
} from "lucide-react";
import { Button } from "../ui/button";
import { useAccount } from "../ui/ui-providers";
import {
  API_URL,
  GAMEMODE_PRESETS,
  categoryLabel,
  controlLabel,
  formatLabel,
  statusLabel,
  type GameMode,
  type TournamentFormat,
  type TournamentStatus,
  type TournamentSummary,
} from "./types";

const MAX_TOURNAMENTS_SHOWN = 20;

export default function TournamentsPage() {
  const { account } = useAccount();
  const [tournaments, setTournaments] = useState<TournamentSummary[]>([]);
  const [filter, setFilter] = useState<"ALL" | TournamentStatus>("ALL");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Teacher create form
  const [teacherMode, setTeacherMode] = useState(false);
  const [name, setName] = useState("");
  const [format, setFormat] = useState<TournamentFormat>("ROUND_ROBIN");
  const [category, setCategory] = useState<GameMode>("BLITZ");
  const [baseMinutes, setBaseMinutes] = useState("5");
  const [incSeconds, setIncSeconds] = useState("0");
  const [maxParticipants, setMaxParticipants] = useState("16");
  const [bestOf, setBestOf] = useState("1");

  const teacherAvailable = account?.user.role === "TEACHER";

  const visibleTournaments = useMemo(() => {
    const filtered = filter === "ALL" ? tournaments : tournaments.filter((t) => t.status === filter);
    return filtered.slice(0, MAX_TOURNAMENTS_SHOWN);
  }, [tournaments, filter]);

  const loadList = useCallback(async (signal?: AbortSignal) => {
    if (!account) return;
    setLoading(true);
    const headers = { Authorization: `Bearer ${account.accessToken}` };
    try {
      const response = await fetch(`${API_URL}/tournaments?limit=${MAX_TOURNAMENTS_SHOWN}`, { headers, signal });
      if (!response.ok) throw new Error("Turnirlarni yuklab bo‘lmadi.");
      const rows = (await response.json()) as TournamentSummary[];
      setTournaments(rows.slice(0, MAX_TOURNAMENTS_SHOWN));
      setError("");
    } catch (failure) {
      if (!signal?.aborted) {
        setError(failure instanceof Error ? failure.message : "Turnirlarni yuklab bo‘lmadi.");
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [account]);

  useEffect(() => {
    if (!account) return;
    const controller = new AbortController();
    void loadList(controller.signal);
    return () => controller.abort();
  }, [account, loadList]);

  function handleCategoryChange(next: GameMode) {
    setCategory(next);
    setBaseMinutes(String(GAMEMODE_PRESETS[next].baseMinutes));
    setIncSeconds(String(GAMEMODE_PRESETS[next].incSeconds));
  }

  async function createTournament(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!account) {
      window.dispatchEvent(new Event("chessdosh:open-auth"));
      return;
    }

    const baseMin = Number(baseMinutes);
    const incSec = Number(incSeconds);
    const maxP = Number(maxParticipants);

    if (!Number.isFinite(baseMin) || baseMin < 1 || baseMin > 60) {
      setError("Vaqt 1 dan 60 daqiqagacha bo‘lishi kerak.");
      return;
    }
    if (!Number.isFinite(incSec) || incSec < 0 || incSec > 60) {
      setError("Qo‘shimcha vaqt 0 dan 60 soniyagacha bo‘lishi kerak.");
      return;
    }
    if (!Number.isFinite(maxP) || maxP < 2 || maxP > 128) {
      setError("Maksimal ishtirokchilar soni 2 dan 128 gacha bo‘lishi kerak.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API_URL}/tournaments`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${account.accessToken}` },
        body: JSON.stringify({
          name: name.trim(),
          format,
          category,
          base: baseMin * 60,
          inc: incSec,
          maxParticipants: maxP,
          bestOf: Number(bestOf),
        }),
        signal: AbortSignal.timeout(8000),
      });
      const data = (await response.json()) as TournamentSummary & { message?: string };
      if (!response.ok) throw new Error(data.message ?? "Turnirni yaratib bo‘lmadi.");
      setName("");
      setTeacherMode(false);
      setNotice(`“${data.name}” turniri yaratildi.`);
      await loadList();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Turnirni yaratib bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="route-page leagues-page" style={{ display: "grid", gap: 24 }}>
      <section className="league-hero" style={{ padding: "32px 36px", gap: 24 }}>
        <div className="league-hero-copy" style={{ display: "grid", gap: 12 }}>
          <p className="eyebrow"><Trophy size={14} /> TURNIRLAR</p>
          <h1>Eng kuchli <span>o‘yinchi kim?</span></h1>
          <p>Bullet, Blitz, Rapid va Classical formatdagi turnirlarda qatnashing, Best-of seriyalarda g‘olib bo‘ling va shohsupaga ko‘tariling.</p>
          <div className="league-hero-meta" style={{ gap: 20, marginTop: 4 }}>
            <span><Users size={15} /> {tournaments.length} / {MAX_TOURNAMENTS_SHOWN} ta turnir</span>
            <span><Swords size={15} /> Avtomatik jadval & podium</span>
          </div>
        </div>
        <div className="league-cup-art" aria-hidden="true">
          <div className="cup-glow" />
          <Trophy size={88} strokeWidth={1.3} />
          <span>TURNIR</span>
          <i className="cup-star star-left">✦</i>
          <i className="cup-star star-right">✦</i>
        </div>
      </section>

      <div className="league-content-grid" style={{ gap: 20, alignItems: "start" }}>
        <main className="league-main" style={{ display: "grid", gap: 20 }}>
          {!account && (
            <section className="card signin-callout" style={{ padding: "20px 24px", gap: 16 }}>
              <span className="callout-icon"><Trophy size={18} /></span>
              <div>
                <strong>Turnirlarni ko‘rish uchun kiring</strong>
                <small>Turnirlar va juftliklar serverdan yuklanadi.</small>
              </div>
              <Button onClick={() => window.dispatchEvent(new Event("chessdosh:open-auth"))}>Kirish</Button>
            </section>
          )}

          {notice && (
            <p className="inline-notice" role="status" style={{ padding: "12px 16px" }}>
              <Check size={15} />
              {notice}
              <button className="icon-button" aria-label="Yopish" onClick={() => setNotice("")}><X size={14} /></button>
            </p>
          )}
          {error && (
            <p className="error" role="alert" style={{ padding: "12px 16px", margin: 0 }}>
              {error}
            </p>
          )}

          {teacherAvailable && (
            <section className="teacher-tools" style={{ padding: 24 }}>
              <div className="teacher-tools-head" style={{ gap: 16 }}>
                <div className="teacher-icon"><School size={19} /></div>
                <div>
                  <p className="eyebrow">O‘QITUVCHI UCHUN</p>
                  <h2>Yangi turnir yaratish</h2>
                  <p>Format, vaqt nazorati, maksimal ishtirokchilar va Best of seriyasini belgilang.</p>
                </div>
                <button
                  className={`teacher-toggle${teacherMode ? " on" : ""}`}
                  onClick={() => setTeacherMode((current) => !current)}
                  aria-pressed={teacherMode}
                >
                  <span />{teacherMode ? "Ochiq" : "Yaratish"}
                </button>
              </div>
              {teacherMode && (
                <div className="teacher-panel" style={{ marginTop: 20, paddingTop: 20 }}>
                  <form className="teacher-form" style={{ gap: 16 }} onSubmit={(event) => void createTournament(event)}>
                    <label>
                      Turnir nomi
                      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Masalan: Bahor kubogi" required />
                    </label>
                    <label>
                      Format
                      <select value={format} onChange={(e) => setFormat(e.target.value as TournamentFormat)}>
                        <option value="ROUND_ROBIN">Aylanma (Round Robin)</option>
                        <option value="SWISS">Shveysarcha (Swiss)</option>
                      </select>
                    </label>
                    <label>
                      O‘yin turi (Gamemode)
                      <select value={category} onChange={(e) => handleCategoryChange(e.target.value as GameMode)}>
                        <option value="BULLET">Bullet (1+0)</option>
                        <option value="BLITZ">Blitz (5+0)</option>
                        <option value="RAPID">Rapid (10+0)</option>
                        <option value="CLASSICAL">Classical (30+0)</option>
                      </select>
                    </label>
                    <label>
                      Vaqt (daqiqa)
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={baseMinutes}
                        onChange={(e) => setBaseMinutes(e.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Qo‘shimcha (soniya)
                      <input
                        type="number"
                        min={0}
                        max={60}
                        value={incSeconds}
                        onChange={(e) => setIncSeconds(e.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Max ishtirokchilar
                      <input
                        type="number"
                        min={2}
                        max={128}
                        value={maxParticipants}
                        onChange={(e) => setMaxParticipants(e.target.value)}
                        required
                      />
                    </label>
                    <label>
                      Best of (Seriya)
                      <select value={bestOf} onChange={(e) => setBestOf(e.target.value)}>
                        <option value="1">Best of 1 (1 o‘yin)</option>
                        <option value="3">Best of 3 (2 g‘alabagacha)</option>
                        <option value="5">Best of 5 (3 g‘alabagacha)</option>
                      </select>
                    </label>
                    <div style={{ alignSelf: "end" }}>
                      <Button type="submit" disabled={busy}><Plus size={16} /> Turnir yaratish</Button>
                    </div>
                  </form>
                </div>
              )}
            </section>
          )}

          {account && (
            <section className="card" style={{ padding: 24 }}>
              <div
                className="section-heading"
                style={{ marginBottom: 20, gap: 16, flexWrap: "wrap", alignItems: "center" }}
              >
                <div>
                  <p className="eyebrow">RO‘YXAT</p>
                  <h2>Barcha turnirlar</h2>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  {(["ALL", "OPEN", "RUNNING", "FINISHED"] as const).map((status) => (
                    <Button
                      key={status}
                      variant={filter === status ? "primary" : "secondary"}
                      onClick={() => setFilter(status)}
                    >
                      {status === "ALL" ? "Barchasi" : statusLabel(status)}
                    </Button>
                  ))}
                  <Button variant="secondary" disabled={loading} onClick={() => void loadList()} aria-label="Yangilash">
                    <RefreshCw size={15} />
                  </Button>
                </div>
              </div>

              {loading && <p className="muted" style={{ padding: "8px 0" }}>Turnirlar yuklanmoqda…</p>}

              {!loading && visibleTournaments.length === 0 ? (
                <div className="empty-state" style={{ padding: "32px 20px" }}>
                  <Trophy size={21} />
                  <strong>Hozircha turnirlar yo‘q</strong>
                  <small>O‘qituvchi yangi turnir yaratgach, shu yerda ko‘rinadi.</small>
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 16 }}>
                  {visibleTournaments.map((item) => {
                    const count = item._count?.participants ?? 0;
                    const max = item.maxParticipants;
                    return (
                      <Link
                        key={item.id}
                        href={`/tournaments/${encodeURIComponent(item.id)}`}
                        className="card"
                        style={{
                          display: "grid",
                          gap: 14,
                          textDecoration: "none",
                          color: "inherit",
                          padding: 20,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                          <span
                            className={`movement-badge ${item.status === "RUNNING" ? "top" : "member"}`}
                            style={{ padding: "4px 10px", borderRadius: 999, fontSize: 12, lineHeight: 1.2 }}
                          >
                            {statusLabel(item.status)}
                          </span>
                          <span className="muted" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
                            {categoryLabel(item.category)} · {controlLabel(item.baseSeconds, item.incSeconds)}
                          </span>
                        </div>

                        <div>
                          <strong style={{ fontSize: 17, display: "block" }}>{item.name}</strong>
                          <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>
                            {formatLabel(item.format)}
                            {item.bestOf && item.bestOf > 1 ? ` · Bo${item.bestOf}` : ""}
                            {item.currentRound > 0 ? ` · ${item.currentRound}-tur` : ""}
                          </div>
                        </div>

                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            paddingTop: 12,
                            borderTop: "1px solid rgba(255, 255, 255, 0.08)",
                          }}
                        >
                          <span className="muted" style={{ fontSize: 13, display: "inline-flex", alignItems: "center", gap: 6 }}>
                            <Users size={14} /> {max ? `${count} / ${max}` : `${count} o‘yinchi`}
                          </span>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 13, fontWeight: 600 }}>
                            Ochish <ArrowRight size={14} />
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </main>

        <aside className="league-rail">
          <section className="card podium-card" style={{ padding: 24 }}>
            <div className="section-heading" style={{ marginBottom: 16 }}>
              <div>
                <p className="eyebrow">QOIDALAR</p>
                <h2>Qanday ishlaydi?</h2>
              </div>
              <Clock3 size={18} className="text-accent" />
            </div>
            <div style={{ display: "grid", gap: 12, fontSize: 13, lineHeight: 1.5 }} className="muted">
              <p style={{ margin: 0 }}><strong>1. Ro‘yxatdan o‘tish:</strong> Talabalar turnirga qo‘shiladi (max ishtirokchi limitigacha).</p>
              <p style={{ margin: 0 }}><strong>2. Juftliklar:</strong> O‘qituvchi boshlagach, turlar avtomatik shakllanadi.</p>
              <p style={{ margin: 0 }}><strong>3. Best of seriya:</strong> Bo3 da 2 g‘alaba, Bo5 da 3 g‘alaba kerak.</p>
              <p style={{ margin: 0 }}><strong>4. G‘oliblar:</strong> Ochko → Buxgo‘ls bo‘yicha 1-, 2-, 3-o‘rinlar aniqlanadi.</p>
            </div>
            <div className="rail-divider" style={{ margin: "18px 0" }} />
            <div className="league-note" style={{ gap: 10 }}>
              <Shield size={16} />
              <span>Barcha natijalar serverda hisoblanadi.</span>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
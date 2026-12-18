"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, Check, Crown, Play, RefreshCw, Shield,
  Swords, Trophy, Users, X,
} from "lucide-react";
import { Button } from "../../ui/button";
import { useAccount } from "../../ui/ui-providers";
import {
  API_URL,
  categoryLabel,
  controlLabel,
  formatLabel,
  statusLabel,
  type Standing,
  type TournamentDetail,
  type TournamentPairing,
} from "../types";

function formatPairScore(pair: TournamentPairing) {
  if (!pair.blackId) return "1 : 0";
  const white = (pair.whiteWins ?? 0) + (pair.draws ?? 0) * 0.5;
  const black = (pair.blackWins ?? 0) + (pair.draws ?? 0) * 0.5;
  return `${white} : ${black}`;
}

export default function TournamentDetailPage() {
  const params = useParams<{ id: string }>();
  const tournamentId = typeof params?.id === "string" ? params.id : "";
  const { account } = useAccount();

  const [detail, setDetail] = useState<TournamentDetail | null>(null);
  const [standings, setStandings] = useState<Standing[]>([]);
  const [tab, setTab] = useState<"pairings" | "standings">("pairings");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const isCreator = !!account && !!detail && detail.creatorId === account.user.id;
  const joined = useMemo(
    () => !!account && standings.some((row) => row.userId === account.user.id),
    [account, standings],
  );
  const isFull = !!detail?.maxParticipants && standings.length >= detail.maxParticipants;

  const unfinishedInCurrentRound = useMemo(() => {
    if (!detail || detail.status !== "RUNNING") return 0;
    return detail.pairings.filter(
      (pair) => pair.round === detail.currentRound && !pair.resultApplied,
    ).length;
  }, [detail]);

  const playerNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const row of standings) {
      if (row.username) map.set(row.userId, row.username);
    }
    return map;
  }, [standings]);

  const pairingsByRound = useMemo(() => {
    const groups = new Map<number, TournamentPairing[]>();
    for (const pair of detail?.pairings ?? []) {
      const list = groups.get(pair.round) ?? [];
      list.push(pair);
      groups.set(pair.round, list);
    }
    return [...groups.entries()].sort((a, b) => b[0] - a[0]);
  }, [detail?.pairings]);

  const topThree = useMemo(() => standings.slice(0, 3), [standings]);

  const loadDetail = useCallback(async (signal?: AbortSignal, silent = false) => {
    if (!account || !tournamentId) return;
    if (!silent) setLoading(true);
    const headers = { Authorization: `Bearer ${account.accessToken}` };
    try {
      const [detailRes, standingsRes] = await Promise.all([
        fetch(`${API_URL}/tournaments/${encodeURIComponent(tournamentId)}`, { headers, signal }),
        fetch(`${API_URL}/tournaments/${encodeURIComponent(tournamentId)}/standings`, { headers, signal }),
      ]);
      if (!detailRes.ok) throw new Error("Turnir ma’lumotlarini yuklab bo‘lmadi.");
      if (!standingsRes.ok) throw new Error("Turnir jadvalini yuklab bo‘lmadi.");
      const nextDetail = (await detailRes.json()) as TournamentDetail;
      const nextStandings = (await standingsRes.json()) as Standing[];
      setDetail(nextDetail);
      setStandings(nextStandings);
      setError("");
    } catch (failure) {
      if (!signal?.aborted) {
        setError(failure instanceof Error ? failure.message : "Turnirni yuklab bo‘lmadi.");
      }
    } finally {
      if (!signal?.aborted && !silent) setLoading(false);
    }
  }, [account, tournamentId]);

  useEffect(() => {
    if (!account || !tournamentId) return;
    const controller = new AbortController();
    void loadDetail(controller.signal);
    return () => controller.abort();
  }, [account, tournamentId, loadDetail]);

  // Auto-refresh live tournament every 10s
  useEffect(() => {
    if (!account || !detail || detail.status !== "RUNNING") return;
    const timer = window.setInterval(() => {
      void loadDetail(undefined, true);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [account, detail?.status, loadDetail]);

  async function runAction(action: "join" | "leave" | "start" | "next-round", successText: string) {
    if (!account || !tournamentId) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${API_URL}/tournaments/${encodeURIComponent(tournamentId)}/${action}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${account.accessToken}` },
        signal: AbortSignal.timeout(10_000),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(data.message ?? "Amalni bajarib bo‘lmadi.");
      setNotice(successText);
      await loadDetail(undefined, true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Amalni bajarib bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="route-page leagues-page" style={{ display: "grid", gap: 20 }}>
      <div>
        <Link href="/tournaments" className="btn btn-secondary" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <ArrowLeft size={15} /> Barcha turnirlar
        </Link>
      </div>

      {!account && (
        <section className="card signin-callout" style={{ padding: "20px 24px", gap: 16 }}>
          <span className="callout-icon"><Trophy size={18} /></span>
          <div>
            <strong>Turnirni ko‘rish uchun kiring</strong>
            <small>Juftliklar va jadval serverdan yuklanadi.</small>
          </div>
          <Button onClick={() => window.dispatchEvent(new Event("chessdosh:open-auth"))}>Kirish</Button>
        </section>
      )}

      {notice && (
        <p className="inline-notice" role="status" style={{ padding: "12px 16px", margin: 0 }}>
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
      {account && loading && !detail && <p className="muted">Turnir yuklanmoqda…</p>}

      {account && detail && (
        <div className="league-content-grid" style={{ gap: 20, alignItems: "start" }}>
          <main className="league-main" style={{ display: "grid", gap: 20 }}>
            <section className="card active-league-card" style={{ padding: 24, display: "grid", gap: 20 }}>
              <div className="active-league-header" style={{ gap: 16 }}>
                <div className="league-medal"><Trophy size={24} /></div>
                <div>
                  <p className="eyebrow">
                    {categoryLabel(detail.category).toUpperCase()} · {controlLabel(detail.baseSeconds, detail.incSeconds)}
                    {detail.bestOf && detail.bestOf > 1 ? ` · BO${detail.bestOf}` : ""}
                  </p>
                  <h2>{detail.name}</h2>
                  <p className="muted">
                    {standings.length}{detail.maxParticipants ? ` / ${detail.maxParticipants}` : ""} ishtirokchi · {detail.currentRound}-tur
                  </p>
                </div>
                <span className="active-status"><i /> {statusLabel(detail.status)}</span>
              </div>

              <div className="league-stat-strip" style={{ gap: 12 }}>
                <div><span>Format</span><strong>{formatLabel(detail.format)}</strong></div>
                <div><span>Vaqt</span><strong>{controlLabel(detail.baseSeconds, detail.incSeconds)}</strong></div>
                <div><span>Seriya</span><strong>Best of {detail.bestOf ?? 1}</strong></div>
              </div>

              <div className="league-action-row" style={{ flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                {account.user.role === "STUDENT" && detail.status === "OPEN" && !joined && (
                  <Button disabled={isFull || busy} onClick={() => void runAction("join", "Turnirga qo‘shildingiz.")}>
                    {isFull ? "Joylar to‘lgan" : "Turnirga qo‘shilish"}
                  </Button>
                )}
                {account.user.role === "STUDENT" && detail.status === "OPEN" && joined && (
                  <Button variant="secondary" disabled={busy} onClick={() => void runAction("leave", "Turnirdan chiqdingiz.")}>
                    Chiqish
                  </Button>
                )}
                {isCreator && detail.status === "OPEN" && (
                  <Button
                    disabled={busy || standings.length < 2}
                    onClick={() => void runAction("start", "Turnir boshlandi va 1-tur juftliklari yaratildi.")}
                  >
                    <Play size={16} /> Turnirni boshlash
                  </Button>
                )}
                {isCreator && detail.status === "RUNNING" && (
                  <Button
                    disabled={busy || unfinishedInCurrentRound > 0}
                    onClick={() => void runAction("next-round", "Keyingi tur boshlandi.")}
                  >
                    <Play size={16} /> Keyingi tur
                  </Button>
                )}
                <Button variant="secondary" disabled={busy} onClick={() => void loadDetail(undefined, true)}>
                  <RefreshCw size={15} /> Yangilash
                </Button>
                {isCreator && detail.status === "RUNNING" && unfinishedInCurrentRound > 0 && (
                  <span className="muted" style={{ fontSize: 13 }}>
                    Keyingi tur uchun {unfinishedInCurrentRound} ta o‘yin tugashini kuting.
                  </span>
                )}
              </div>
            </section>

            <section className="card league-standings-card" style={{ padding: 24 }}>
              <div className="section-heading" style={{ marginBottom: 20, gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                <div>
                  <p className="eyebrow">MA’LUMOT</p>
                  <h2>{tab === "pairings" ? "Setka & Juftliklar" : "Turnir jadvali"}</h2>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <Button variant={tab === "pairings" ? "primary" : "secondary"} onClick={() => setTab("pairings")}>
                    <Swords size={15} /> Juftliklar
                  </Button>
                  <Button variant={tab === "standings" ? "primary" : "secondary"} onClick={() => setTab("standings")}>
                    <Trophy size={15} /> Jadval
                  </Button>
                </div>
              </div>

              {tab === "pairings" ? (
                pairingsByRound.length === 0 ? (
                  <div className="empty-state" style={{ padding: "32px 20px" }}>
                    <Swords size={20} />
                    <strong>Juftliklar hali yaratilmagan</strong>
                    <small>O‘qituvchi turnirni boshlagach, o‘yinlar shu yerda ko‘rinadi.</small>
                  </div>
                ) : (
                  <div style={{ display: "grid", gap: 20 }}>
                    {pairingsByRound.map(([round, pairs]) => (
                      <div key={round} className="league-table-wrap">
                        <h3 style={{ marginBottom: 10 }}>{round}-tur</h3>
                        <table className="league-table">
                          <thead>
                            <tr><th>OQ</th><th>HISOB</th><th>QORA</th><th>HOLAT</th><th>O‘YIN</th></tr>
                          </thead>
                          <tbody>
                            {pairs.map((pair) => {
                              const whiteName = pair.whiteUsername ?? playerNames.get(pair.whiteId) ?? pair.whiteId.slice(0, 6);
                              const blackName = pair.blackId
                                ? (pair.blackUsername ?? playerNames.get(pair.blackId) ?? pair.blackId.slice(0, 6))
                                : "BYE (+1)";
                              const isMine = pair.whiteId === account.user.id || pair.blackId === account.user.id;
                              return (
                                <tr key={pair.id} className={isMine ? "current-player" : ""}>
                                  <td><strong>{whiteName}</strong></td>
                                  <td><strong>{formatPairScore(pair)}</strong></td>
                                  <td><strong>{blackName}</strong></td>
                                  <td>
                                    <span
                                      className={`movement-badge ${pair.resultApplied ? "top" : "member"}`}
                                      style={{ padding: "4px 10px", borderRadius: 999, fontSize: 12 }}
                                    >
                                      {pair.resultApplied ? "Yakunlangan" : "Jarayonda"}
                                    </span>
                                  </td>
                                  <td style={{ textAlign: "center" }}>
                                    {pair.gameId && isMine ? (
                                      <Link
                                        href={`/game/${encodeURIComponent(pair.gameId)}`}
                                        style={{
                                          display: "inline-flex",
                                          alignItems: "center",
                                          justifyContent: "center",
                                          padding: "6px 14px",
                                          borderRadius: 8,
                                          fontSize: 13,
                                          fontWeight: 600,
                                          textDecoration: "none",
                                          background: pair.resultApplied ? "rgba(255,255,255,0.08)" : "#74c64f",
                                          color: pair.resultApplied ? "#e5e7eb" : "#0b1a10",
                                        }}
                                      >
                                        {pair.resultApplied ? "Ko‘rish" : "O‘ynash"}
                                      </Link>
                                    ) : "—"}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ))}
                  </div>
                )
              ) : (
                <div className="league-table-wrap">
                  <table className="league-table">
                    <thead>
                      <tr>
                        <th>O‘RIN</th>
                        <th>O‘YINCHI</th>
                        <th>G‘</th>
                        <th>D</th>
                        <th>M</th>
                        <th>OCHKO</th>
                        <th>BUXGO‘LS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {standings.map((row) => (
                        <tr key={row.userId} className={row.userId === account.user.id ? "current-player" : ""}>
                          <td><span className={`rank-badge rank-${row.rank}`}>{String(row.rank).padStart(2, "0")}</span></td>
                          <td>
                            <div className="table-player">
                              <span className="avatar tiny">{(row.username ?? "?").slice(0, 1)}</span>
                              <strong>{row.username ?? `O‘yinchi ${row.rank}`}</strong>
                              {row.userId === account.user.id && <span className="you-tag">SIZ</span>}
                            </div>
                          </td>
                          <td>{row.wins ?? 0}</td>
                          <td>{row.draws ?? 0}</td>
                          <td>{row.losses ?? 0}</td>
                          <td><strong className="xp-number">{row.points}</strong></td>
                          <td>{row.buchholz}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {standings.length === 0 && (
                    <div className="empty-state" style={{ padding: "32px 20px" }}>
                      <Users size={20} />
                      <strong>Hozircha ishtirokchilar yo‘q</strong>
                      <small>Talabalar qo‘shilgach jadval to‘ladi.</small>
                    </div>
                  )}
                </div>
              )}
            </section>
          </main>

          <aside className="league-rail">
            <section className="card podium-card" style={{ padding: 24 }}>
              <div className="section-heading" style={{ marginBottom: 16 }}>
                <div>
                  <p className="eyebrow">SHOHSUPA</p>
                  <h2>Top 3 g‘olib</h2>
                </div>
                <Crown size={18} className="text-accent" />
              </div>

              {topThree.length > 0 ? (
                <div className="podium">
                  {topThree.map((entry, index) => (
                    <div className={`podium-player place-${index + 1}`} key={entry.userId}>
                      <span className="podium-crown">{index === 0 ? <Crown size={17} /> : null}</span>
                      <div className="avatar podium-avatar">{(entry.username ?? "?").slice(0, 1)}</div>
                      <strong>{entry.username ?? `O‘yinchi ${entry.rank}`}</strong>
                      <small>{entry.points} ochko</small>
                      <span className="podium-bar">{index + 1}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">Ishtirokchilar qo‘shilgach shohsupa shu yerda ko‘rinadi.</p>
              )}

              <div className="rail-divider" style={{ margin: "18px 0" }} />
              <div className="league-note" style={{ gap: 10 }}>
                <Shield size={16} />
                <span>O‘yin natijalari avtomatik hisoblanadi.</span>
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
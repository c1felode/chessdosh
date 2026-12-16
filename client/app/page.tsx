"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import {
  ArrowDownRight, ArrowRight, Crown, Flame, Gamepad2, GraduationCap,
  Handshake, History, ShieldCheck, Sparkles, Swords, Target, Timer, Trophy, Zap,
} from "lucide-react";
import { defaultRecentModes, parseRecentModes, recentGames, recentModesSnapshot, recordRecentMode, subscribeRecentModes } from "../src/data/catalog";
import { MiniBoard } from "./ui/mini-board";

const modeIcons = { zap: Zap, timer: Timer, hourglass: Timer };
const outcomes = {
  win: { label: "G‘alaba", icon: ArrowDownRight },
  loss: { label: "Mag‘lubiyat", icon: ArrowRight },
  draw: { label: "Durang", icon: ShieldCheck },
} as const;

export default function HomePage() {
  const router = useRouter();
  const recentModesRaw = useSyncExternalStore(subscribeRecentModes, recentModesSnapshot, () => "");
  const modes = useMemo(() => parseRecentModes(recentModesRaw), [recentModesRaw]);
  const [selectedModeId, setSelectedModeId] = useState<string | null>(null);
  const selectedMode = modes.find((mode) => mode.id === selectedModeId) ?? modes[0] ?? defaultRecentModes[0];

  function startQuickMatch() {
    recordRecentMode(selectedMode);
    router.push(`/play?auto=1&control=${encodeURIComponent(selectedMode.timeControl)}`);
  }

  return (
    <div className="home-page">
      <section className="feature-banner">
        <div className="banner-glow" aria-hidden="true" />
        <div className="banner-copy">
          <div className="banner-kicker"><Sparkles size={14} /> YANGI MAVSUM · 2026</div>
          <h1>Shaxmatda keyingi yurish — <span>sizniki.</span></h1>
          <p>O‘zbekiston shaxmat hamjamiyatiga qo‘shiling. O‘ynang, o‘rganing va o‘z ligangizda yuqorilang.</p>
          <Link className="ui-button ui-button-light" href="/leagues">Mavsumni ko‘rish <ArrowRight size={17} /></Link>
        </div>
        <div className="banner-art" aria-hidden="true">
          <span className="banner-orbit orbit-one" /><span className="banner-orbit orbit-two" />
          <span className="banner-piece">♞</span><span className="banner-crown"><Crown size={24} /></span>
          <span className="banner-stat"><Trophy size={15} /> BRONZA LIGASI</span>
        </div>
      </section>

      <div className="home-columns">
        <section className="home-primary">
          <div className="welcome-row">
            <div>
              <p className="eyebrow">BUGUNGI MASHG‘ULOT</p>
              <h2>Har bir yurish sizni kuchaytiradi</h2>
            </div>
            <div className="rating-pill"><span className="rating-dot" /> 1,248 <span className="muted">Blits reytingi</span></div>
          </div>

          <section className="card quick-play-card">
            <div className="section-heading">
              <div><p className="eyebrow">TEZKOR BOSHLASH</p><h2>So‘nggi o‘yin rejimlari</h2></div>
              <span className="count-badge">3 ta</span>
            </div>
            <div className="recent-mode-grid">
              {modes.map((mode) => {
                const Icon = modeIcons[mode.icon];
                return (
                  <button
                    className={`mode-card${selectedMode.id === mode.id ? " selected" : ""}`}
                    key={mode.id}
                    onClick={() => setSelectedModeId(mode.id)}
                    aria-pressed={selectedMode.id === mode.id}
                  >
                    <span className="mode-icon"><Icon size={19} /></span>
                    <span className="mode-copy"><strong>{mode.title}</strong><small>{mode.timeControl} · {mode.pool === "bullet" ? "Bullet" : mode.pool === "rapid" ? "Rapid" : "Blits"}</small></span>
                    <span className="mode-rating">{mode.rating}</span>
                  </button>
                );
              })}
            </div>
            <button className="play-cta" onClick={startQuickMatch}>
              <span className="play-cta-icon"><Swords size={20} /></span>
              <span><strong>O‘ynash</strong><small>{selectedMode.title} · {selectedMode.timeControl} bo‘yicha raqib izlash</small></span>
              <ArrowRight className="play-cta-arrow" size={20} />
            </button>
            <div className="quick-actions">
              <Link className="action-row" href="/play">
                <span className="action-icon online"><Gamepad2 size={19} /></span>
                <span className="action-copy"><strong>Onlayn o‘ynash</strong><small>Rejim va vaqtni o‘zingiz tanlang</small></span>
                <ArrowRight size={17} />
              </Link>
              <Link className="action-row" href="/play?mode=bot">
                <span className="action-icon bot"><Sparkles size={19} /></span>
                <span className="action-copy"><strong>Bot bilan o‘ynash</strong><small>Stockfish darajasini sozlang</small></span>
                <ArrowRight size={17} />
              </Link>
              <Link className="action-row" href="/play/friend">
                <span className="action-icon friend"><Handshake size={19} /></span>
                <span className="action-copy"><strong>Do‘st bilan o‘ynash</strong><small>Taklif havolasini ulashing</small></span>
                <ArrowRight size={17} />
              </Link>
            </div>
          </section>

          <section className="dashboard-shortcuts">
            <Link href="/academy" className="shortcut-card academy-shortcut">
              <span className="shortcut-icon"><GraduationCap size={22} /></span>
              <span className="eyebrow">AKADEMIYA</span><strong>Keyingi darsni boshlang</strong><small>5 bosqich · 50 ta dars</small>
              <ArrowRight size={18} />
            </Link>
            <Link href="/puzzles" className="shortcut-card puzzle-shortcut">
              <span className="shortcut-icon"><Target size={22} /></span>
              <span className="eyebrow">KUN MASALASI</span><strong>Taktikani charxlang</strong><small>Bugungi to‘plam · 10 ta masala</small>
              <ArrowRight size={18} />
            </Link>
          </section>
        </section>

        <aside className="home-rail">
          <section className="card recent-games-card">
            <div className="section-heading">
              <div><p className="eyebrow">PARTIYALAR TARIXI</p><h2>So‘nggi o‘yinlar</h2></div>
              <Link className="subtle-link" href="/play"><History size={16} /> Barchasi</Link>
            </div>
            <div className="game-history-list">
              {recentGames.map((game) => {
                const result = outcomes[game.result];
                const ResultIcon = result.icon;
                return (
                  <article className="game-history-item" key={game.id}>
                    <MiniBoard fen={game.fen} />
                    <div className="game-details">
                      <div className="game-opponent"><strong>{game.opponent}</strong><span className="rating-mini">{game.rating}</span></div>
                      <div className="game-outcome-row">
                        <span className={`result-badge ${game.result}`}><ResultIcon size={13} /> {result.label}</span>
                        <span className="accuracy"><Target size={12} /> {game.accuracy}%</span>
                      </div>
                      <small>{game.playedAt}</small>
                    </div>
                    <button className="icon-button review-button" aria-label={`${game.opponent} bilan o‘yinni ochish`} onClick={() => router.push("/play")}>
                      <ArrowRight size={16} />
                    </button>
                  </article>
                );
              })}
            </div>
            <Link className="full-width-link" href="/play">O‘yinlar tarixini ochish <ArrowRight size={16} /></Link>
          </section>

          <section className="card weekly-card">
            <div className="section-heading">
              <div><p className="eyebrow">HAFTALIK LIGA</p><h2>Bronza ligasi</h2></div>
              <span className="league-emblem"><Crown size={18} /></span>
            </div>
            <div className="league-mini-stats">
              <div><span>O‘rningiz</span><strong>#5</strong></div>
              <div><span>Haftalik XP</span><strong>1,020</strong></div>
              <div><span>Yakunlanishiga</span><strong>3 kun</strong></div>
            </div>
            <div className="progress-track"><span style={{ width: "62%" }} /></div>
            <Link className="full-width-link" href="/leagues">Liga jadvalini ko‘rish <ArrowRight size={16} /></Link>
          </section>

          <section className="streak-card">
            <div className="streak-flame"><Flame size={25} fill="currentColor" /></div>
            <div><p className="eyebrow">BARQARORLIK</p><strong>5 kun ketma-ket</strong><small>Bugun bir partiya o‘ynab, seriyani saqlang.</small></div>
            <Timer size={18} className="streak-clock" />
          </section>
        </aside>
      </div>
    </div>
  );
}

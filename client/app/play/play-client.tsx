"use client";

import { Chess } from "chess.js";
import { useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Sparkles, UserRound } from "lucide-react";
import { ChessBoard } from "../chess-board";
import { BotPlay } from "../ui/bot-play";
import { ModeSwitcher, type PlayMode } from "../ui/mode-switcher";
import { OnlinePlay } from "../online-play";
import { useAccount } from "../ui/ui-providers";
import { useRatings } from "../ui/use-ratings";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:3001";
const controls = [
  { group: "BULLET", choices: [{ value: "60+0", label: "1 min" }, { value: "120+1", label: "2 | 1" }] },
  { group: "BLITS", choices: [{ value: "180+0", label: "3 min" }, { value: "180+2", label: "3 | 2" }, { value: "300+0", label: "5 min" }] },
  { group: "RAPID", choices: [{ value: "600+0", label: "10 min" }, { value: "900+10", label: "15 | 10" }] },
];

function GuestPlay({ modeSwitcher, control, setControl }: {
  modeSwitcher: ReactNode;
  control: string;
  setControl: (control: string) => void;
}) {
  const [chess] = useState(() => new Chess());
  return (
    <section className="play-layout play-page-layout">
      <div className="play-board-column">
        <div className="board-player-card"><div className="avatar bot-avatar"><UserRound size={19} /></div><div><strong>Onlayn raqib</strong><small>Yaqin reytingdagi o‘yinchi</small></div><span className="player-rating">—</span></div>
        <ChessBoard chess={chess} canMove={false} onMove={() => undefined} />
        <div className="board-player-card bottom-player"><div className="avatar player-avatar">S</div><div><strong>Siz</strong><small>Oq donalar · mehmon</small></div><span className="engine-status">Demo taxta</span></div>
      </div>
      <aside className="side-card play-control-panel">
        {modeSwitcher}
        <div className="panel-title-row"><div><p className="eyebrow">TEZKOR PARTIYA</p><h2>Rejimni tanlang</h2></div></div>
        {controls.map((group) => (
          <div className="time-control-group" key={group.group}>
            <p className="eyebrow">{group.group}</p>
            <div className="time-control-grid">
              {group.choices.map((choice) => (
                <button key={choice.value} className={`time-control${control === choice.value ? " active" : ""}`} onClick={() => setControl(choice.value)}>{choice.label}</button>
              ))}
            </div>
          </div>
        ))}
        <div className="signin-callout"><span className="callout-icon"><Sparkles size={22} /></span><div><strong>Onlayn qidiruvga tayyormisiz?</strong><small>Hisobga kiring, reytingingizni saqlang va raqib toping.</small></div></div>
        <button className="ui-button ui-button-primary wide-button" onClick={() => window.dispatchEvent(new Event("chessdosh:open-auth"))}>Kirish va raqib izlash</button>
        <p className="form-note">Reytinglar Bullet, Blits va Rapid uchun alohida yuritiladi.</p>
      </aside>
    </section>
  );
}

export default function PlayClient({ routeGameId, routeMode }: { routeGameId?: string; routeMode?: PlayMode }) {
  const { account } = useAccount();
  const { ratings, error: ratingsError } = useRatings();
  const params = useSearchParams();
  const requestedControl = params.get("control") ?? "";
  const initialControl = controls.some((group) => group.choices.some((choice) => choice.value === requestedControl)) ? requestedControl : "180+0";
  const [mode, setMode] = useState<PlayMode>(routeMode ?? (params.get("mode") === "bot" ? "bot" : "online"));
  const [control, setControl] = useState(initialControl);
  const [autoSearch, setAutoSearch] = useState(params.get("auto") === "1");
  const initialGameId = routeGameId ?? params.get("game");
  const [base] = control.split("+").map(Number);
  const currentRating = base >= 600 ? ratings?.RAPID : base <= 60 ? ratings?.BULLET : ratings?.BLITZ;
  const modeSwitcher = <ModeSwitcher value={mode} onChange={(next) => {
    setMode(next);
    setAutoSearch(false);
  }} />;

  return (
    <div className={`route-page play-route${initialGameId || mode === "bot" ? " game-route-active" : ""}`}>
      {!initialGameId && mode !== "bot" && <div className="page-heading play-heading">
        <div><p className="eyebrow">O‘YIN MAYDONI</p><h1>Partiyani boshlang</h1><p className="muted">O‘z tempingizni tanlang, taxtaga o‘tiring va keyingi yurishni toping.</p></div>
        <div className="rating-badge"><span className="rating-dot" /><strong>{account ? currentRating ?? "…" : "—"}</strong><span>reyting</span></div>
      </div>
      }
      {ratingsError && <p className="error" role="alert">{ratingsError}</p>}
      {mode === "bot" ? (
        <BotPlay />
      ) : account ? (
        <OnlinePlay key={`${initialGameId ?? "queue"}-${initialControl}`} apiUrl={API_URL} token={account.accessToken} userId={account.user.id} initialGameId={initialGameId}
          autoSearch={autoSearch && !initialGameId} initialControl={control} rating={currentRating ?? null} />
      ) : (
        <GuestPlay modeSwitcher={modeSwitcher} control={control} setControl={setControl} />
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { Chess } from "chess.js";
import { defaultPieces } from "react-chessboard";
import { useTranslations } from "next-intl";
import { useState, type CSSProperties } from "react";
import { ChevronLeft, Grid2X2, Monitor, Palette, Search, Settings2 } from "lucide-react";
import { boards, pieceStyles, presets, persistAppearance, useAppearance, type Appearance } from "../appearance";
import { useAccount } from "../ui/ui-providers";
import { ChessBoard } from "../chess-board";
import { Button } from "../ui/button";
import { ThemeToggle } from "../ui/theme-toggle";

type SettingsTab = "boards" | "pieces" | "background" | "presets" | "display";

const categories = [
  { label: "Doskalar", icon: Grid2X2, tab: "boards" as const },
  { label: "Figuralar", icon: Grid2X2, tab: "pieces" as const },
  { label: "Fon va mavzu", icon: Monitor, tab: "background" as const },
  { label: "Tayyor uslublar", icon: Palette, tab: "presets" as const },
  { label: "Yurish sozlamalari", icon: Settings2, tab: "display" as const },
];

const tabs: { id: SettingsTab; label: string }[] = [
  { id: "boards", label: "Doskalar" },
  { id: "pieces", label: "Figuralar" },
  { id: "background", label: "Fon" },
  { id: "presets", label: "Tayyor uslublar" },
  { id: "display", label: "Yurish sozlamalari" },
];

export default function Settings() {
  const t = useTranslations("settings");
  const saved = useAppearance();
  const { account } = useAccount();
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Appearance | null>(null);
  const [status, setStatus] = useState("");
  const [tab, setTab] = useState<SettingsTab>("boards");
  const [preview, setPreview] = useState(() => {
    const chess = new Chess();
    chess.move("e4");
    return chess;
  });
  const value = draft ?? saved;

  function update(patch: Partial<Appearance>) {
    setDraft({ ...value, ...patch });
    setStatus("");
  }

  function selectPreset(id: keyof typeof presets) {
    const [board, pieces] = presets[id];
    update({ preset: id, board, pieces });
  }

  return (
    <main className="settings-page">
      <header className="settings-header">
        <Link href="/" className="settings-back"><ChevronLeft size={17} /> {t("back")}</Link>
        <div><p className="eyebrow">CHESSDOSH</p><h1>{t("title")}</h1></div>
        <span />
      </header>
      <section className="settings-workspace">
        <aside className="settings-sidebar">
          <label className="settings-search"><Search size={16} /><input aria-label="Sozlamalarni qidirish" placeholder="Sozlamalarni qidirish" /></label>
          <nav aria-label="Sozlamalar bo‘limlari">
            {categories.map(({ label, icon: Icon, tab: categoryTab }) => (
              <button key={label} type="button" className={`settings-nav-item${tab === categoryTab ? " active" : ""}`} onClick={() => setTab(categoryTab)}>
                <Icon size={18} /><span>{label}</span>
              </button>
            ))}
          </nav>
        </aside>
        <div className="settings-main">
          <div className="settings-main-heading">
            <div><h2>{tab === "boards" ? t("board") : tab === "pieces" ? t("pieces") : tab === "background" ? "Fon va mavzu" : tab === "display" ? "Yurish sozlamalari" : t("preset")}</h2>
              <p>Shaxmat taxtangiz ko‘rinishini o‘zingizga moslang.</p></div>
          </div>
          <div className="settings-tabs" role="tablist" aria-label="Taxta sozlamalari">
            {tabs.map((item) => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id}
              className={tab === item.id ? "active" : ""} onClick={() => setTab(item.id)}>{item.label}</button>)}
          </div>
          <form onSubmit={async (event) => {
            event.preventDefault();
            if (saving) return;
            setSaving(true);
            try {
              await persistAppearance(value, account?.accessToken);
              setDraft(current => current === draft ? null : current);
              setStatus(t("saved"));
            }
            catch { setStatus(t("failed")); }
            finally { setSaving(false); }
          }}>
            <div className="settings-editor-row">
              <div className="settings-editor">
                {tab === "boards" && <>
                  <div className="settings-section-title"><div><h3>Doskalar</h3><p>Yorug‘ va to‘q kataklar to‘plamidan tanlang.</p></div><Palette size={18} /></div>
                  <div className="board-theme-grid">
                    {Object.entries(boards).map(([id, [light, dark]]) => (
                      <button key={id} type="button" className={`board-theme-option${value.board === id ? " selected" : ""}`}
                        aria-pressed={value.board === id} onClick={() => update({ board: id as Appearance["board"], preset: "" })}>
                        <span className="board-theme-swatch" style={{ "--tile-light": light, "--tile-dark": dark } as CSSProperties}>
                          {Array.from({ length: 16 }, (_, index) => <i key={index} />)}
                        </span>
                        <span>{t(`boards.${id}`)}</span>
                      </button>
                    ))}
                  </div>
                </>}
                {tab === "pieces" && <>
                  <div className="settings-section-title"><div><h3>Figuralar uslubi</h3><p>O‘qilishi qulay, o‘ziga xos SVG figurani tanlang.</p></div><Grid2X2 size={18} /></div>
                  <div className="piece-style-grid">
                    {pieceStyles.map((id) => (
                      <button key={id} type="button" className={`piece-style-option${value.pieces === id ? " selected" : ""}`}
                        data-style={id} aria-pressed={value.pieces === id} onClick={() => update({ pieces: id, preset: "" })}>
                        <span className="piece-style-sample">
                          <span>{defaultPieces.wK()}</span><span>{defaultPieces.bQ()}</span><span>{defaultPieces.wN()}</span>
                        </span>
                        <strong>{t(`piecesList.${id}`)}</strong>
                      </button>
                    ))}
                  </div>
                </>}
                {tab === "background" && <>
                  <div className="settings-section-title"><div><h3>Fon va mavzu</h3><p>Sayt ranglarini kunduzgi yoki tungi ko‘rinishga o‘tkazing.</p></div><Monitor size={18} /></div>
                  <div className="background-setting-card">
                    <div><strong>Sayt mavzusi</strong><small>Tanlangan mavzu ushbu qurilmada saqlanadi.</small></div>
                    <ThemeToggle />
                  </div>
                  <p className="settings-help">Taxta ranglari alohida ravishda “Doskalar” bo‘limida o‘zgartiriladi.</p>
                </>}
                {tab === "presets" && <>
                  <div className="settings-section-title"><div><h3>Tayyor sozlamalar</h3><p>Bir bosishda uyg‘un taxta va figura to‘plamini qo‘llang.</p></div><Settings2 size={18} /></div>
                  <div className="preset-grid">
                    {Object.entries(presets).map(([id, [board, pieces]]) => (
                      <button key={id} type="button" className={`preset-option${value.preset === id ? " selected" : ""}`}
                        aria-pressed={value.preset === id} onClick={() => selectPreset(id as keyof typeof presets)}>
                        <span className="board-theme-swatch" style={{ "--tile-light": boards[board][0], "--tile-dark": boards[board][1] } as CSSProperties}>
                          {Array.from({ length: 16 }, (_, index) => <i key={index} />)}
                        </span>
                        <strong>{t(`presetList.${id}`)}</strong>
                        <small>{t(`boards.${board}`)} · {t(`piecesList.${pieces}`)}</small>
                      </button>
                    ))}
                  </div>
                </>}
                {tab === "display" && <div className="settings-display-options">
                  <h3>Taxta ko‘rinishi</h3>
                  <label>{t("coords")}<select value={value.coords} onChange={(event) => update({ coords: event.target.value as Appearance["coords"] })}>
                    {(["inside", "outside", "off"] as const).map((id) => <option key={id} value={id}>{t(id)}</option>)}
                  </select></label>
                  <label className="settings-check"><input type="checkbox" checked={value.last} onChange={(event) => update({ last: event.target.checked })} />{t("last")}</label>
                  <label className="settings-check"><input type="checkbox" checked={value.legal} onChange={(event) => update({ legal: event.target.checked })} />{t("legal")}</label>
                  <fieldset><legend>{t("motion")}</legend>
                    {(["both", "click", "drag"] as const).map((id) => <label className="settings-check" key={id}>
                      <input type="radio" name="motion" checked={value.motion === id} onChange={() => update({ motion: id })} />{t(id)}
                    </label>)}
                  </fieldset>
                </div>}
                <div className="settings-actions">
                  <Button type="button" variant="secondary" onClick={() => { setDraft(null); setStatus(""); }}>{t("cancel")}</Button>
                  <Button type="submit" disabled={saving}>{t("save")}</Button>
                  <span role="status">{status}</span>
                </div>
              </div>
              <aside className="settings-preview-card">
                <div className="settings-preview-heading"><div><p className="eyebrow">JONLI NAMUNA</p><h3>{t("preview")}</h3></div><span className="preview-live-dot" /></div>
                <ChessBoard chess={preview} preview={value} lastMove={preview.history({ verbose: true }).at(-1)}
                  color={preview.turn()} canMove={!preview.isGameOver()} onMove={(move) => {
                    const next = new Chess(preview.fen());
                    next.move(move);
                    setPreview(next);
                  }} />
                <p className="settings-help">Yurishlarni sinab ko‘ring — saqlanmagan o‘zgarishlar ham shu yerda ko‘rinadi.</p>
              </aside>
            </div>
          </form>
        </div>
      </section>
    </main>
  );
}

"use client";

import Link from "next/link";
import { Chess } from "chess.js";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { boards, pieceStyles, presets, saveAppearance, useAppearance, type Appearance } from "../appearance";
import { ChessBoard } from "../chess-board";
import { Button } from "../ui/button";
import { ThemeToggle } from "../ui/theme-toggle";

export default function Settings() {
  const t = useTranslations("settings");
  const saved = useAppearance();
  const [draft, setDraft] = useState<Appearance | null>(null);
  const [status, setStatus] = useState("");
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

  return (
    <main className="settings-page">
      <header className="settings-header">
        <Link href="/" className="ui-button ui-button-secondary">{t("back")}</Link>
        <h1>{t("title")}</h1>
        <ThemeToggle />
      </header>
      <section className="settings-layout">
        <form className="side-card settings-form" onSubmit={(event) => {
          event.preventDefault();
          try { saveAppearance(value); setDraft(null); setStatus(t("saved")); }
          catch { setStatus(t("failed")); }
        }}>
          <h2>{t("appearance")}</h2>
          <label>{t("board")}<select value={value.board} onChange={(e) => update({ board: e.target.value as Appearance["board"], preset: "" })}>
            {Object.keys(boards).map(id => <option key={id} value={id}>{t(`boards.${id}`)}</option>)}
          </select></label>
          <label>{t("pieces")}<select value={value.pieces} onChange={(e) => update({ pieces: e.target.value as Appearance["pieces"], preset: "" })}>
            {pieceStyles.map(id => <option key={id} value={id}>{t(`piecesList.${id}`)}</option>)}
          </select></label>
          <label>{t("preset")}<select value={value.preset} onChange={(e) => {
            const preset = e.target.value as Appearance["preset"];
            if (!preset) { update({ preset }); return; }
            const [board, pieces] = presets[preset];
            update({ preset, board, pieces });
          }}>
            <option value="">{t("custom")}</option>
            {Object.keys(presets).map(id => <option key={id} value={id}>{t(`presetList.${id}`)}</option>)}
          </select></label>
          <label>{t("coords")}<select value={value.coords} onChange={(e) => update({ coords: e.target.value as Appearance["coords"] })}>
            {(["inside", "outside", "off"] as const).map(id => <option key={id} value={id}>{t(id)}</option>)}
          </select></label>
          <label><input type="checkbox" checked={value.last} onChange={(e) => update({ last: e.target.checked })} /> {t("last")}</label>
          <label><input type="checkbox" checked={value.legal} onChange={(e) => update({ legal: e.target.checked })} /> {t("legal")}</label>
          <fieldset><legend>{t("motion")}</legend>
            {(["both", "click", "drag"] as const).map(id => <label key={id}>
              <input type="radio" name="motion" checked={value.motion === id} onChange={() => update({ motion: id })} /> {t(id)}
            </label>)}
          </fieldset>
          <div className="online-controls">
            <Button type="submit">{t("save")}</Button>
            <Button variant="secondary" onClick={() => { setDraft(null); setStatus(""); }}>{t("cancel")}</Button>
          </div>
          <p role="status">{status}</p>
        </form>
        <div className="settings-preview">
          <h2>{t("preview")}</h2>
          <ChessBoard chess={preview} preview={value} lastMove={preview.history({ verbose: true }).at(-1)}
            color={preview.turn()} canMove={!preview.isGameOver()} onMove={(move) => {
              const next = new Chess(preview.fen());
              next.move(move);
              setPreview(next);
            }} />
        </div>
      </section>
    </main>
  );
}

"use client";

import { Bot, Radio } from "lucide-react";

export type PlayMode = "online" | "bot";

export function ModeSwitcher({ value, onChange }: { value: PlayMode; onChange: (mode: PlayMode) => void }) {
  return (
    <div className="play-mode-switcher" role="tablist" aria-label="O‘yin turi">
      <button role="tab" aria-selected={value === "online"} className={value === "online" ? "selected" : ""} onClick={() => onChange("online")}>
        <Radio size={16} /> Onlayn o‘ynash
      </button>
      <button role="tab" aria-selected={value === "bot"} className={value === "bot" ? "selected" : ""} onClick={() => onChange("bot")}>
        <Bot size={16} /> Bot bilan
      </button>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";

export function ClockView({ name, remainingMs, receivedAt, active }: {
  name: string;
  remainingMs?: number;
  receivedAt?: number;
  active: boolean;
}) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => setTick(performance.now()), 100);
    return () => window.clearInterval(timer);
  }, [active]);

  const elapsed = active && receivedAt !== undefined ? Math.max(0, tick - receivedAt) : 0;
  const seconds = remainingMs === undefined ? null : Math.max(0, Math.ceil((remainingMs - elapsed) / 1000));

  return (
    <div className="online-clock" data-active={active}>
      <span>{name}</span>
      <span role="timer">{seconds === null ? "–:––" : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`}</span>
    </div>
  );
}

"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import PlayClient from "./play-client";

function PlayEntry() {
  const params = useSearchParams();
  const router = useRouter();
  useEffect(() => {
    const gameId = params.get("game");
    if (gameId) router.replace(`/game/${encodeURIComponent(gameId)}`);
    else if (params.get("mode") === "bot") router.replace("/game-with-bot");
  }, [params, router]);
  return <PlayClient />;
}

export default function PlayPage() {
  return (
    <Suspense fallback={<div className="route-page loading-card">O‘yin maydoni yuklanmoqda…</div>}>
      <PlayEntry />
    </Suspense>
  );
}

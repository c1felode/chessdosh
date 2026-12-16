import { Suspense } from "react";
import PlayClient from "./play-client";

export default function PlayPage() {
  return (
    <Suspense fallback={<div className="route-page loading-card">O‘yin maydoni yuklanmoqda…</div>}>
      <PlayClient />
    </Suspense>
  );
}

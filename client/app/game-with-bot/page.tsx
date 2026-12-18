import { Suspense } from "react";
import PlayClient from "../play/play-client";

export default function BotGamePage() {
  return <Suspense fallback={<div className="game-loading">Shaxmat taxtasi yuklanmoqda…</div>}><PlayClient routeMode="bot" /></Suspense>;
}

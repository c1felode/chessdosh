import { Suspense } from "react";
import PlayClient from "../../play/play-client";

async function GameRoomLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PlayClient routeGameId={id} />;
}

export default function GamePage({ params }: PageProps<'/game/[id]'>) {
  return (
    <Suspense fallback={<div className="game-loading">Shaxmat taxtasi yuklanmoqda…</div>}>
      <GameRoomLoader params={params} />
    </Suspense>
  );
}
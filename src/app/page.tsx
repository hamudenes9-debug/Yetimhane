import { site } from "@/lib/site";

import GameCanvas from "@/components/game/GameCanvas";

export default function Home() {
  return (
    <main>
      <h1 className="visually-hidden">{site.name}</h1>
      <GameCanvas />
    </main>
  );
}

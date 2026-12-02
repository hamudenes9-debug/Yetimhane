"use client";

import { useEffect, useRef } from "react";

import { createGame } from "@/game/engine";

/**
 * Oyun motorunu React'e bağlayan ince sarmalayıcı.
 * Tüm sahne, arayüz ve kontroller `src/game/engine.ts` içinde — tek kaynak.
 */
export default function GameCanvas() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const game = createGame({ mount, bedModelUrl: "/Hospital_Bed.usdz" });
    return () => game.dispose();
  }, []);

  return <div ref={mountRef} className="game-mount" />;
}

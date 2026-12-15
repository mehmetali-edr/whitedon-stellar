"use client";
// Recent on-chain activity (/api/activity), shared by the home page feeds; refreshed every 30 s.
import { useEffect, useState } from "react";
import type { ChainEvent } from "./activity";

let cache: ChainEvent[] = [];
let loading: Promise<void> | null = null;
const subs = new Set<(e: ChainEvent[]) => void>();
async function load() {
  try {
    const j = await fetch("/api/activity", { cache: "no-store" }).then((r) => r.json());
    if (Array.isArray(j.events)) cache = j.events;
  } catch {}
  subs.forEach((f) => f(cache));
}

export function useChainActivity() {
  const [ev, setEv] = useState<ChainEvent[]>(cache);
  useEffect(() => {
    subs.add(setEv);
    if (!loading) {
      loading = load();
      setInterval(load, 30_000);
    }
    return () => void subs.delete(setEv);
  }, []);
  return ev;
}

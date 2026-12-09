"use client";
// One shared poller for /api/inkind (need lists + shipments) and the action helper.
import { useSyncExternalStore } from "react";
import type { Need, PublicShipment } from "./inkindTypes";
import { guestId } from "./useDonor";
import { useChain } from "./useChain";

export type InkindView = { needs: Need[]; shipments: PublicShipment[] };
let data: InkindView | null = null;
const subs = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

async function load() {
  if (typeof document !== "undefined" && document.hidden && data) return;
  try {
    const r = await fetch("/api/inkind?guest=" + guestId(), { cache: "no-store" });
    if (r.ok) data = await r.json();
  } catch {}
  subs.forEach((f) => f());
}
export const refreshInkind = () => load();

function subscribe(f: () => void) {
  subs.add(f);
  if (!timer) {
    load();
    timer = setInterval(load, 8000);
  }
  return () => {
    subs.delete(f);
    if (!subs.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

export function useInkind() {
  useChain(); // registers created campaigns (e.g. #8 Rize) so titles resolve
  return useSyncExternalStore(subscribe, () => data, () => null);
}

export async function inkindAction<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const r = await fetch("/api/inkind", { method: "POST", body: JSON.stringify({ guest: guestId(), ...body }) });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error), j);
  await load();
  return j;
}

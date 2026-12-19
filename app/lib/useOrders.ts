"use client";
// Purchase orders (one shared poller) and the order actions.
import { useSyncExternalStore } from "react";
import type { PublicOrder } from "./orderTypes";

export type OrderView = PublicOrder & {
  paid: boolean;
  escrow?: { amount: number; approved: boolean; released: boolean; disputed: boolean; receiver: string };
  delivery: { at: number; tx: string | null; sha256: string }[];
  invoiceView?: { name: string; score: number | null; verdict: string; tx: string | null };
};
let data: OrderView[] | null = null;
const subs = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
async function load() {
  if (typeof document !== "undefined" && document.hidden && data) return;
  try {
    const r = await fetch("/api/orders", { cache: "no-store" });
    if (r.ok) data = (await r.json()).orders;
  } catch {}
  subs.forEach((f) => f());
}
function subscribe(f: () => void) {
  subs.add(f);
  if (!timer) {
    load();
    timer = setInterval(load, 15000);
  }
  return () => {
    subs.delete(f);
    if (!subs.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}
export const useOrders = () => useSyncExternalStore(subscribe, () => data, () => null);
export const refreshOrders = () => load();

export async function orderPost<T = { order: OrderView }>(body: Record<string, unknown>): Promise<T> {
  const r = await fetch("/api/orders", { method: "POST", body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error(j.error ?? "Request failed");
  await load();
  return j;
}

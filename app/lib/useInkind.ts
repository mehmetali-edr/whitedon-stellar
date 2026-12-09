"use client";
// One shared poller for /api/inkind (need lists + shipments) and the action helpers.
import { useSyncExternalStore } from "react";
import type { Need, Shipment } from "./inkindTypes";
import { getAddress, signOnly } from "./useStellarWallet";

export type PublicShipment = Omit<Shipment, "donor"> & { donorTag: string; mine: boolean };
export type InkindView = { needs: Need[]; shipments: PublicShipment[] };
let data: InkindView | null = null;
const subs = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;

async function load() {
  if (typeof document !== "undefined" && document.hidden && data) return;
  try {
    const r = await fetch("/api/inkind?address=" + (getAddress() ?? ""), { cache: "no-store" });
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
  return useSyncExternalStore(subscribe, () => data, () => null);
}

async function post<T>(body: Record<string, unknown>): Promise<T> {
  const r = await fetch("/api/inkind", { method: "POST", body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error), j);
  return j;
}

/** Donor actions, tied to the connected wallet's address. */
export async function inkindAction<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const address = getAddress();
  if (!address) throw new Error("Connect your wallet first.");
  const j = await post<T>({ address, ...body });
  await load();
  return j;
}

/** Depot actions: the server builds the record tx, the charity's wallet signs it, then we send it back. */
export async function depotAction<T = Record<string, unknown>>(action: "receive" | "redirect", body: Record<string, unknown>): Promise<T> {
  const signer = getAddress();
  if (!signer) throw new Error("Connect the charity's wallet first.");
  const b = await post<{ xdr: string }>({ action: action + "-build", signer, ...body });
  const signedXdr = await signOnly(b.xdr);
  const j = await post<T>({ action, signedXdr, ...body });
  await load();
  return j;
}

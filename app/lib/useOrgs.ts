"use client";
// Verified organizations (one shared poller) and the wallet-signed apply / approve actions.
import { useSyncExternalStore } from "react";
import type { OrgRecord } from "./orgTypes";
import { getAddress, signOnly } from "./useStellarWallet";

export type OrgsView = { orgs: Record<string, OrgRecord>; known: string[] };
let data: OrgsView | null = null;
const subs = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
async function load() {
  try {
    const r = await fetch("/api/orgs", { cache: "no-store" });
    if (r.ok) data = await r.json();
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
export const useOrgs = () => useSyncExternalStore(subscribe, () => data, () => null);
export const refreshOrgs = () => load();

async function post<T>(body: Record<string, unknown>): Promise<T> {
  const r = await fetch("/api/orgs", { method: "POST", body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  return j;
}
/** The charity signs its application in its own wallet. */
export async function applyOrg(a: { name: string; licenseNo: string; authority: string }) {
  const wallet = getAddress();
  if (!wallet) throw new Error("Connect the charity's wallet first.");
  const { xdr } = await post<{ xdr: string }>({ action: "apply-build", wallet, ...a });
  const signedXdr = await signOnly(xdr);
  await post({ action: "apply", wallet, signedXdr, ...a });
  await load();
}
/** The verification desk signs the approval in its own wallet. */
export async function approveOrg(name: string) {
  const signer = getAddress();
  if (!signer) throw new Error("Connect the verification desk's wallet first.");
  const { xdr } = await post<{ xdr: string }>({ action: "approve-build", name, signer });
  const signedXdr = await signOnly(xdr);
  await post({ action: "approve", name, signedXdr });
  await load();
}

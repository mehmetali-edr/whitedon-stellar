"use client";
// Campaign + escrow snapshot from /api/campaigns, shared by every component, and the
// Trustless Work action helper: the server builds the XDR, the user's wallet signs it.
import { useSyncExternalStore } from "react";
import type { MilestonePlan } from "./milestones";
import type { EscrowView } from "./tw";
import type { Evidence } from "./evidence";
import { signOnly } from "./useStellarWallet";

export type CampaignStellar = {
  id: number;
  slug: string;
  zakatEligible: boolean;
  plan: MilestonePlan[];
  contractId: string | null;
  escrow: EscrowView | null;
  escrowError: string | null;
  closedAt: number | null;
  evidence: Evidence[];
};
export type CampaignsState = {
  campaigns: CampaignStellar[];
  roles: { approver: string; serviceProvider: string; platformAddress: string; releaseSigner: string; disputeResolver: string };
  twReady: boolean;
  ipfsReady: boolean;
  storage: "file" | "upstash" | "temporary";
};

let state: CampaignsState | null = null;
const subs = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
async function load() {
  if (typeof document !== "undefined" && document.hidden && state) return;
  try {
    const r = await fetch("/api/campaigns", { cache: "no-store" });
    if (r.ok) state = await r.json();
  } catch {}
  subs.forEach((f) => f());
}
export const refreshCampaigns = load;
function subscribe(f: () => void) {
  subs.add(f);
  if (!timer) {
    load();
    timer = setInterval(load, 10_000);
  }
  return () => {
    subs.delete(f);
    if (!subs.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}
export function useCampaigns() {
  return useSyncExternalStore(subscribe, () => state, () => null);
}

/** Runs one escrow action with the connected wallet: build → sign in wallet → send. */
export async function twAct(body: Record<string, unknown> & { action: string; contractId: string; signer: string }, extra?: { closeCampaign?: number }) {
  const b = await fetch("/api/tw/build", { method: "POST", body: JSON.stringify(body) }).then((r) => r.json());
  if (b.error) throw new Error(b.error);
  const signedXdr = await signOnly(b.unsignedXdr);
  const s = await fetch("/api/tw/send", { method: "POST", body: JSON.stringify({ signedXdr, ...extra, log: { action: body.action, contractId: body.contractId, actor: body.signer, amount: body.amount, index: body.index, reason: body.reason } }) }).then((r) => r.json());
  if (s.error) throw new Error(s.error);
  if (body.action === "fund" && typeof body.amount === "number") rememberGift({ contractId: body.contractId, from: body.signer, amount: body.amount, tx: s.txHash, at: new Date().toISOString() });
  await load();
  return { hash: s.txHash as string };
}

/** Gifts made from this browser, shown on My donations at once (the chain-backed list catches up within seconds). */
export type LocalGift = { contractId: string; from: string; amount: number; tx: string; at: string };
const GIFTS = "whitedon-my-gifts";
export function localGifts(address: string | null): LocalGift[] {
  if (!address || typeof localStorage === "undefined") return [];
  try {
    return (JSON.parse(localStorage.getItem(GIFTS) ?? "[]") as LocalGift[]).filter((g) => g.from === address);
  } catch {
    return [];
  }
}
function rememberGift(g: LocalGift) {
  try {
    const all = JSON.parse(localStorage.getItem(GIFTS) ?? "[]") as LocalGift[];
    if (!all.some((x) => x.tx === g.tx)) all.push(g);
    localStorage.setItem(GIFTS, JSON.stringify(all.slice(-50)));
  } catch {}
}

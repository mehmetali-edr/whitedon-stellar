// Activity read straight from Stellar (Horizon), so the feed survives redeploys and does not depend
// on the app's own log. We read the recent operations of the demo role accounts (donor, charity,
// approver, release signer, resolver), keep the contract calls that touch a campaign escrow or the
// zakat contract, and label them. Amounts come from Horizon's asset balance changes.
import "server-only";
import { xdr, scValToNative } from "@stellar/stellar-sdk";
import cfg from "./stellar-config.json";
import { escrowIds } from "./tw";
import { ZAKAT_ID } from "./stellar";

export type ChainEvent = { id: string; tx: string; t: number; campaign: number | null; kind: string; amount?: number; from?: string; contract?: string };

const ACCOUNTS = ["donor", "org", "signer1", "signer2", "resolver"].map((k) => (cfg.accounts as Record<string, string>)[k]).filter(Boolean);
const KIND: Record<string, string> = {
  fund_escrow: "fund",
  change_milestone_status: "deliver",
  approve_milestone: "approve",
  release_milestone_funds: "release",
  dispute_milestone: "dispute",
  resolve_milestone_dispute: "resolve",
  withdraw_remaining_funds: "withdraw",
  pay_zakat: "zakat",
  start_hawl: "hawl",
};

type Op = {
  type: string; transaction_hash: string; source_account?: string; created_at: string; transaction_successful?: boolean;
  parameters?: { type: string; value: string }[];
  asset_balance_changes?: { type: string; from?: string; to?: string; amount: string; asset_code?: string }[];
};

let cache: { at: number; events: ChainEvent[] } | null = null;

async function escrowMap() {
  const map = new Map<string, number>();
  for (const src of [cfg.previousEscrows as Record<string, string>, cfg.campaignEscrows as Record<string, string>, (await escrowIds().catch(() => ({}))) as Record<string, string>])
    for (const [k, v] of Object.entries(src ?? {})) map.set(v, Number(k));
  return map;
}

const opsOf = (account: string, limit: number) =>
  fetch(`${cfg.horizon}/accounts/${account}/operations?order=desc&limit=${limit}`, { signal: AbortSignal.timeout(8000) })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => ((j?._embedded?.records ?? []) as Op[]))
    .catch(() => [] as Op[]);

/** Turns Horizon operations into WhiteDon events (escrow calls and zakat payments only). */
function parse(ops: Op[], map: Map<string, number>, seen = new Set<string>()): ChainEvent[] {
  const out: ChainEvent[] = [];
  for (const op of ops) {
    if (op.type !== "invoke_host_function" || op.transaction_successful === false || seen.has(op.transaction_hash)) continue;
    const params = op.parameters ?? [];
    if (params.length < 2) continue;
    let contract = "", fn = "";
    try {
      contract = String(scValToNative(xdr.ScVal.fromXDR(params[0].value, "base64")));
      fn = String(scValToNative(xdr.ScVal.fromXDR(params[1].value, "base64")));
    } catch {
      continue;
    }
    const kind = KIND[fn];
    const isZakat = contract === ZAKAT_ID;
    if (!kind || (!isZakat && !map.has(contract))) continue;
    seen.add(op.transaction_hash);
    const changes = op.asset_balance_changes ?? [];
    const amount =
      kind === "fund" ? changes.filter((c) => c.to === contract).reduce((a, c) => a + Number(c.amount), 0)
      : kind === "zakat" ? changes.filter((c) => c.to && map.has(c.to)).reduce((a, c) => a + Number(c.amount), 0)
      : kind === "release" || kind === "resolve" || kind === "withdraw" ? changes.filter((c) => c.from === contract).reduce((a, c) => a + Number(c.amount), 0)
      : undefined;
    const zakatTo = kind === "zakat" ? changes.find((c) => c.to && map.has(c.to))?.to : undefined;
    out.push({
      id: "c-" + op.transaction_hash,
      tx: op.transaction_hash,
      t: Math.floor(Date.parse(op.created_at) / 1000),
      campaign: isZakat ? (zakatTo ? map.get(zakatTo)! : null) : map.get(contract)!,
      kind,
      amount,
      from: changes.find((c) => c.to === contract || (zakatTo && c.to === zakatTo))?.from ?? op.source_account,
      contract: isZakat ? zakatTo : contract,
    });
  }
  return out;
}

export async function chainActivity(limit = 40): Promise<ChainEvent[]> {
  if (cache && Date.now() - cache.at < 30_000) return cache.events.slice(0, limit);
  const map = await escrowMap();
  const seen = new Set<string>();
  const pages = await Promise.all(ACCOUNTS.map((a) => opsOf(a, 60)));
  const out = pages.flatMap((ops) => parse(ops, map, seen));
  out.sort((a, b) => b.t - a.t);
  cache = { at: Date.now(), events: out };
  return out.slice(0, limit);
}

/** One wallet's own gifts (escrow deposits and zakat payments it signed), read from Stellar. */
export async function giftsOf(account: string): Promise<ChainEvent[]> {
  const [map, ops] = await Promise.all([escrowMap(), opsOf(account, 200)]);
  return parse(ops.filter((o) => o.source_account === account), map).filter((e) => (e.kind === "fund" || e.kind === "zakat") && (e.amount ?? 0) > 0);
}

import "server-only";
// Fystack MPC treasury for the charity (server only). The charity's operating treasury lives in a
// Fystack MPC wallet: no single key exists, and payouts above the workspace's auto-approval limit
// wait for the charity's approval group in Fystack. Campaign money never sits here: it stays in the
// Trustless Work escrows until a release pays the supplier directly.
// Auth per https://docs.fystack.io/authentication: HMAC-SHA256 over
// "method=…&path=…&timestamp=…&body=…", hex, then base64 of the hex string.
import { createHmac, randomUUID } from "node:crypto";
import { store } from "./store";
import { HORIZON } from "./stellar";

const ENV = (process.env.FYSTACK_ENV ?? "sandbox").toLowerCase() === "production" ? "production" : "sandbox";
const BASE = process.env.FYSTACK_API_URL ?? (ENV === "production" ? "https://api.fystack.io" : "https://api.enterprise-sandbox.fystack.io");
const DASHBOARD = ENV === "production" ? "https://app.fystack.io" : "https://enterprise-sandbox.fystack.io";
export const NETWORK = ENV === "production" ? "STELLAR_MAINNET" : "STELLAR_TESTNET";
const KEY = "fystack-treasury";

export const fystackConfigured = () => !!(process.env.FYSTACK_API_KEY && process.env.FYSTACK_API_SECRET && process.env.FYSTACK_WORKSPACE_ID);

export function signHeaders(method: string, path: string, body: string, ts = Math.floor(Date.now() / 1000)) {
  const canonical = `method=${method}&path=${path}&timestamp=${ts}&body=${body}`;
  const hex = createHmac("sha256", process.env.FYSTACK_API_SECRET ?? "").update(canonical).digest("hex");
  return {
    "ACCESS-API-KEY": process.env.FYSTACK_API_KEY ?? "",
    "ACCESS-TIMESTAMP": String(ts),
    "ACCESS-SIGN": Buffer.from(hex).toString("base64"),
  };
}

async function call<T>(method: "GET" | "POST", path: string, payload?: unknown, extra: Record<string, string> = {}): Promise<T> {
  const full = "/api/v1" + path;
  const body = payload === undefined ? "" : JSON.stringify(payload);
  // The signed path is the path without the query string; if Fystack rejects that, retry with it.
  const send = (signed: string) => fetch(BASE + full, {
    method,
    headers: { "Content-Type": "application/json", ...signHeaders(method, signed, body), ...extra },
    body: body || undefined,
    cache: "no-store",
  });
  let r = await send(full.split("?")[0]);
  if (r.status === 401 && full.includes("?")) r = await send(full);
  const text = await r.text();
  let j: { data?: T; message?: string; error?: string } = {};
  try { j = JSON.parse(text); } catch { /* not JSON */ }
  if (!r.ok) throw new Error(`Fystack ${r.status}: ${j.message ?? j.error ?? text.slice(0, 160)}`);
  return (j.data ?? (j as T)) as T;
}

export type Treasury = { walletId: string; name: string; createdAt: number };
export type Balance = { assetId: string; symbol: string; network?: string; balance: string; onHold?: string; available?: string };
export type Payout = { id: string; status: string; amount: string; asset: string; to: string; approvals?: { status: string }[]; tx?: string; at: number; threshold?: number };

/** Reads a withdrawal from a Fystack answer, whether flat or under "withdrawal". */
function withdrawalOf(raw: Record<string, unknown>) {
  const w = ((raw.withdrawal ?? raw) as Record<string, unknown>) ?? {};
  const tx = (w.transaction ?? {}) as Record<string, unknown>;
  return {
    id: String(w.id ?? w.withdrawal_id ?? raw.withdrawal_id ?? ""),
    status: String(w.status ?? raw.status ?? ""),
    approvals: (w.withdrawal_approvals ?? raw.withdrawal_approvals) as { status: string }[] | undefined,
    // The hash sits in different fields across Fystack answers; fall back to the first 64-hex value.
    tx: ((tx.tx_hash ?? tx.hash ?? w.tx_hash ?? w.transaction_hash) as string | undefined) ?? (JSON.stringify(w).match(/\b[a-f0-9]{64}\b/i) ?? [undefined])[0],
  };
}

export const treasury = () => store.get<Treasury>(KEY);

/** Creates the charity's MPC treasury wallet once (idempotent). */
export async function createTreasury(name = "WhiteDon charity treasury"): Promise<Treasury> {
  const have = await treasury();
  if (have) return have;
  const w = await call<{ wallet_id: string; status: string }>("POST", "/wallets", { name, wallet_type: "mpc", wallet_purpose: "general" });
  const t = { walletId: w.wallet_id, name, createdAt: Date.now() };
  await store.set(KEY, t);
  return t;
}

export async function balances(walletId: string): Promise<Balance[]> {
  const rows = await call<Record<string, unknown>[]>("GET", `/wallets/${walletId}/balances?network_code=${NETWORK}`);
  return (Array.isArray(rows) ? rows : []).map((b) => {
    const asset = (b.asset ?? {}) as Record<string, unknown>;
    return {
      assetId: String(asset.id ?? b.asset_id ?? ""),
      symbol: String(asset.symbol ?? b.symbol ?? "?"),
      network: String((asset.network as Record<string, unknown> | undefined)?.internal_code ?? b.network_code ?? NETWORK),
      balance: String(b.balance ?? "0"),
      onHold: b.on_hold != null ? String(b.on_hold) : undefined,
      available: b.available_balance != null ? String(b.available_balance) : undefined,
    };
  });
}

/** The wallet's Stellar address (G…), wherever Fystack returns it: Stellar support is new and the
 * docs do not name the field yet, so the wallet detail and deposit-address answers are scanned. */
export async function stellarAddress(walletId: string): Promise<string | null> {
  const find = (v: unknown) => (JSON.stringify(v ?? null).match(/\bG[A-Z2-7]{55}\b/) ?? [null])[0];
  for (const p of [`/wallets/${walletId}`, `/wallets/${walletId}/deposit-address?address_type=stellar`, `/wallets/${walletId}/deposit-address?address_type=xlm`, `/wallets/${walletId}/addresses`]) {
    try {
      const a = find(await call<unknown>("GET", p));
      if (a) return a;
    } catch { /* try the next one */ }
  }
  return null;
}

/** The treasury's latest payouts, straight from Fystack (the source of truth). */
export async function payouts(walletId: string, address?: string | null): Promise<Payout[]> {
  const rows = await call<Record<string, unknown>[]>("GET", `/wallets/${walletId}/withdrawals?limit=5`);
  const list: Payout[] = (Array.isArray(rows) ? rows : []).slice(0, 5).map((r) => {
    const w = withdrawalOf(r);
    const asset = (r.asset ?? {}) as Record<string, unknown>;
    return { id: w.id, status: w.status, amount: String(r.amount ?? ""), asset: String(asset.symbol ?? ""), to: String(r.recipient_address ?? ""), approvals: w.approvals, tx: w.tx, at: Date.parse(String(r.created_at ?? "")) || 0, threshold: Number(((r.wallet ?? {}) as Record<string, unknown>).threshold ?? 0) || undefined };
  });
  // Paid ones without a hash: ask Fystack for the detail, then read the payment from Stellar itself.
  const paid = list.filter((p) => !p.tx && ["SUCCESS", "EXECUTED"].includes(p.status));
  if (!paid.length) return list;
  let onChain: { to?: string; amount?: string; transaction_hash: string }[] = [];
  if (address) {
    onChain = await fetch(`${HORIZON}/accounts/${address}/payments?order=desc&limit=50`, { cache: "no-store" })
      .then((r) => r.json()).then((j) => j?._embedded?.records ?? []).catch(() => []);
  }
  for (const p of paid) {
    p.tx = await call<Record<string, unknown>>("GET", `/wallets/${walletId}/withdrawals/${p.id}`).then((d) => withdrawalOf(d).tx).catch(() => undefined);
    if (!p.tx) {
      const hit = onChain.find((x) => x.to === p.to && Number(x.amount) === Number(p.amount) && !list.some((q) => q !== p && q.tx === x.transaction_hash));
      p.tx = hit?.transaction_hash;
    }
  }
  return list;
}

/** Asks Fystack to pay from the treasury. Above the auto-approval limit it waits for the approval group. */
export async function requestPayout(walletId: string, assetId: string, amount: string, to: string): Promise<{ id: string; status: string }> {
  const w = withdrawalOf(await call<Record<string, unknown>>(
    "POST", `/wallets/${walletId}/request-withdrawal`, { asset_id: assetId, amount, recipient_address: to }, { "X-Idempotency-Key": randomUUID() }));
  return { id: w.id, status: w.status || "PENDING_APPROVAL" };
}

export const fystackInfo = () => ({ env: ENV, network: NETWORK, dashboard: DASHBOARD });

import "server-only";
// Fystack MPC treasury for the charity (server only). The charity's operating treasury lives in a
// Fystack MPC wallet: no single key exists, and payouts above the workspace's auto-approval limit
// wait for the charity's approval group in Fystack. Campaign money never sits here: it stays in the
// Trustless Work escrows until a release pays the supplier directly.
// Auth per https://docs.fystack.io/authentication: HMAC-SHA256 over
// "method=…&path=…&timestamp=…&body=…", hex, then base64 of the hex string.
import { createHmac, randomUUID } from "node:crypto";
import { store } from "./store";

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
  const r = await fetch(BASE + full, {
    method,
    headers: { "Content-Type": "application/json", ...signHeaders(method, full, body), ...extra },
    body: body || undefined,
    cache: "no-store",
  });
  const text = await r.text();
  let j: { data?: T; message?: string; error?: string } = {};
  try { j = JSON.parse(text); } catch { /* not JSON */ }
  if (!r.ok) throw new Error(`Fystack ${r.status}: ${j.message ?? j.error ?? text.slice(0, 160)}`);
  return (j.data ?? (j as T)) as T;
}

export type Treasury = { walletId: string; name: string; createdAt: number };
export type Balance = { assetId: string; symbol: string; network?: string; balance: string; onHold?: string; available?: string };
export type Payout = { id: string; status: string; amount: string; asset: string; to: string; approvals?: { status: string }[]; tx?: string; at: number };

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

/** The wallet's Stellar address, if Fystack returns one (Stellar support is new; not yet documented). */
export async function stellarAddress(walletId: string): Promise<string | null> {
  for (const t of ["stellar", "xlm"]) {
    try {
      const r = await call<{ address?: string }>("GET", `/wallets/${walletId}/deposit-address?address_type=${t}`);
      if (r?.address && /^G[A-Z2-7]{55}$/.test(r.address)) return r.address;
    } catch { /* try the next type */ }
  }
  return null;
}

const PAYOUTS = "fystack-payouts";
export const payouts = async () => (await store.get<Payout[]>(PAYOUTS)) ?? [];

/** Asks Fystack to pay from the treasury. Above the auto-approval limit it waits for the approval group. */
export async function requestPayout(walletId: string, assetId: string, amount: string, to: string, asset: string): Promise<Payout> {
  const r = await call<{ id?: string; withdrawal_id?: string; status: string; withdrawal_approvals?: { status: string }[] }>(
    "POST", `/wallets/${walletId}/request-withdrawal`, { asset_id: assetId, amount, recipient_address: to }, { "X-Idempotency-Key": randomUUID() });
  const p: Payout = { id: String(r.withdrawal_id ?? r.id ?? ""), status: r.status, amount, asset, to, approvals: r.withdrawal_approvals, at: Date.now() };
  await store.set(PAYOUTS, [p, ...(await payouts())].slice(0, 20));
  return p;
}

export async function refreshPayout(walletId: string, p: Payout): Promise<Payout> {
  if (!p.id || ["SUCCESS", "FAILED", "CANCELLED"].includes(p.status)) return p;
  const r = await call<{ status: string; withdrawal_approvals?: { status: string }[]; transaction?: { tx_hash?: string } }>("GET", `/wallets/${walletId}/withdrawals/${p.id}`);
  return { ...p, status: r.status, approvals: r.withdrawal_approvals ?? p.approvals, tx: r.transaction?.tx_hash ?? p.tx };
}

export const fystackInfo = () => ({ env: ENV, network: NETWORK, dashboard: DASHBOARD });

// Trustless Work (milestone escrow) on the server, testnet REST API (dev.api.trustlesswork.com).
// The API builds unsigned XDR; the role holder's own wallet signs it; we pass the signed XDR
// back to /helper/send-transaction. This module never signs for approvers, release signers
// or the dispute resolver.
import "server-only";
import { USDC, a, fromUnits, readContract } from "./stellar";
import { PLANS, ROLES, STATUS } from "./milestones";
import { CAMPAIGNS } from "./catalog";
import { store, update } from "./store";
import scfg from "./stellar-config.json";

export const TW_URL = process.env.TRUSTLESS_WORK_API_URL || "https://dev.api.trustlesswork.com";
export const twReady = () => !!process.env.TRUSTLESS_WORK_API_KEY?.trim();
const T = "multi-release";

async function call<R = Record<string, unknown>>(method: "GET" | "POST", path: string, body?: Record<string, unknown>): Promise<R> {
  if (!twReady()) throw new Error("No Trustless Work API key (TRUSTLESS_WORK_API_KEY in app/.env.local).");
  const url = new URL(TW_URL + path);
  if (method === "GET" && body) for (const [k, v] of Object.entries(body)) url.searchParams.set(k, String(v));
  const r = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", "x-api-key": process.env.TRUSTLESS_WORK_API_KEY!.trim() },
    body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(45_000),
  });
  const text = await r.text();
  let j: unknown = text;
  try {
    j = JSON.parse(text);
  } catch {}
  if (!r.ok) {
    const m = (j as { message?: unknown })?.message;
    throw new Error(`Trustless Work ${r.status}: ${Array.isArray(m) ? m.join("; ") : typeof m === "string" ? m : text.slice(0, 300)}`);
  }
  return j as R;
}
export const twError = (e: unknown) => (e as Error)?.message ?? String(e);

// ---------------------------------------------------------------- escrow ids per campaign
type EscrowMap = Record<string, string>;
export async function escrowIds(): Promise<EscrowMap> {
  const saved = (await store.get<EscrowMap>("escrows")) ?? {};
  return { ...(scfg.campaignEscrows as EscrowMap), ...saved };
}
export async function saveEscrowId(campaign: number, contractId: string) {
  await update<EscrowMap>("escrows", {}, (m) => void (m[String(campaign)] = contractId));
}

export function deployPayload(campaign: number) {
  const meta = CAMPAIGNS.find((c) => c.id === campaign);
  const plan = PLANS[campaign];
  if (!meta || !plan) throw new Error("Unknown campaign");
  return {
    signer: ROLES.serviceProvider,
    engagementId: `whitedon-${meta.slug}`,
    title: `WhiteDon · ${meta.title}`.slice(0, 80),
    description: `${meta.org} · ${meta.location}. Each delivery is paid only after the approver and a different release signer sign.`,
    platformFee: 0,
    roles: ROLES,
    milestones: plan.map((m) => ({ description: m.description, amount: m.amount, receiver: m.receiver })),
    trustline: { address: USDC.issuer, symbol: USDC.code },
  };
}

// ---------------------------------------------------------------- reads
export type MilestoneView = {
  index: number;
  description: string;
  amount: number;
  receiver: string;
  status: string;
  evidence: string;
  approved: boolean;
  released: boolean;
  disputed: boolean;
  resolved: boolean;
  disputeReason: string;
};
export type EscrowView = {
  contractId: string;
  balance: number;
  deposited: number;
  released: number;
  deposits: { from: string; amount: number; tx?: string; at?: string; kind?: "zakat" | "sadaqah" }[];
  milestones: MilestoneView[];
  events: { kind: string; actor: string | null; tx: string; at: string }[];
};

type RawMilestone = { description: string; amount: number | string; receiver: string; status?: string; evidence?: string; approved?: boolean; flags?: { approved?: boolean; released?: boolean; disputed?: boolean; resolved?: boolean } };
type RawEscrow = { contractId?: string; balance?: number | string; milestones: RawMilestone[] };

/** Our own action log (who did what, which tx), kept off chain for the feed and deposits list. */
export type TwLog = { campaign: number; contractId: string; action: string; actor: string; tx: string; at: number; amount?: number; index?: number; reason?: string };
export const readLog = async () => (await store.get<TwLog[]>("twlog")) ?? [];
export const addLog = (l: TwLog) => update<TwLog[]>("twlog", [], (a) => void a.push(l));

const cache = new Map<string, { at: number; v: EscrowView }>();
export async function getEscrow(contractId: string, maxAgeMs = 8000): Promise<EscrowView> {
  const c = cache.get(contractId);
  if (c && Date.now() - c.at < maxAgeMs) return c.v;
  try {
    const [raw, bal] = await Promise.all([
      call<RawEscrow[]>("GET", "/helper/get-escrow-by-contract-ids", { "contractIds[]": contractId, validateOnChain: true }),
      // the balance is read straight from the USDC contract, not from the API
      readContract<bigint>(USDC.sac, "balance", [a.addr(contractId)]).catch(() => null),
    ]);
    const e = Array.isArray(raw) ? raw[0] : (raw as RawEscrow);
    const log = (await readLog()).filter((l) => l.contractId === contractId);
    const deposits: EscrowView["deposits"] = log.filter((l) => l.action === "fund").map((l) => ({ from: l.actor, amount: l.amount ?? 0, tx: l.tx, at: new Date(l.at * 1000).toISOString(), kind: l.reason === "zakat" || l.reason === "sadaqah" ? (l.reason as "zakat" | "sadaqah") : undefined }));
    // Gifts read from Stellar itself, so totals survive a wiped app log (temporary storage).
    const known = new Set(deposits.map((d) => d.tx));
    const { chainActivity } = await import("./chainActivity");
    for (const ev of await chainActivity(200).catch(() => []))
      if (ev.contract === contractId && (ev.kind === "fund" || ev.kind === "zakat") && ev.amount && ev.from && !known.has(ev.tx))
        deposits.push({ from: ev.from, amount: ev.amount, tx: ev.tx, at: new Date(ev.t * 1000).toISOString(), kind: ev.kind === "zakat" ? "zakat" : undefined });
    const milestones: MilestoneView[] = (e?.milestones ?? []).map((m, index) => {
      const f = m.flags ?? {};
      const disputeLog = log.filter((l) => l.action === "dispute" && l.index === index).at(-1);
      return {
        index,
        description: m.description,
        amount: Number(m.amount) || 0,
        receiver: m.receiver,
        status: m.status ?? "",
        evidence: m.evidence ?? "",
        approved: !!(f.approved ?? m.approved),
        released: !!f.released,
        disputed: !!f.disputed,
        resolved: !!f.resolved,
        disputeReason: disputeLog?.reason ?? "",
      };
    });
    const v: EscrowView = {
      contractId,
      balance: bal !== null ? fromUnits(bal) : Number(e?.balance ?? 0) || 0,
      deposited: deposits.reduce((s, d) => s + d.amount, 0),
      released: milestones.filter((m) => m.released).reduce((s, m) => s + m.amount, 0),
      deposits,
      milestones,
      events: log.filter((l) => l.action !== "fund").map((l) => ({ kind: l.action, actor: l.actor, tx: l.tx, at: new Date(l.at * 1000).toISOString() })),
    };
    cache.set(contractId, { at: Date.now(), v });
    return v;
  } catch (e) {
    if (c) return c.v;
    throw e;
  }
}
export const invalidateEscrow = (id?: string) => (id ? cache.delete(id) : cache.clear());

// ---------------------------------------------------------------- operate: unsigned XDR for the caller's wallet
type Dist = { address: string; amount: number }[];
export type TwAction =
  | { action: "fund"; contractId: string; signer: string; amount: number }
  | { action: "deliver"; contractId: string; signer: string; index: number; evidence: string }
  | { action: "approve"; contractId: string; signer: string; index: number }
  | { action: "release"; contractId: string; signer: string; index: number }
  | { action: "dispute"; contractId: string; signer: string; index: number; reason: string }
  | { action: "resolve"; contractId: string; signer: string; index: number; distributions: Dist }
  | { action: "withdraw"; contractId: string; signer: string; distributions: Dist };

export async function build(a: TwAction): Promise<string> {
  const P = `/escrow/${T}`;
  const i = "index" in a ? String(a.index) : "";
  let r: { unsignedTransaction?: string };
  switch (a.action) {
    case "fund":
      r = await call("POST", `${P}/fund-escrow`, { contractId: a.contractId, signer: a.signer, amount: a.amount });
      break;
    case "deliver":
      r = await call("POST", `${P}/change-milestone-status`, { contractId: a.contractId, milestoneIndex: i, newStatus: STATUS.delivered, newEvidence: a.evidence, serviceProvider: a.signer });
      break;
    case "approve":
      r = await call("POST", `${P}/approve-milestone`, { contractId: a.contractId, milestoneIndex: i, approver: a.signer });
      break;
    case "release":
      r = await call("POST", `${P}/release-milestone-funds`, { contractId: a.contractId, milestoneIndex: i, releaseSigner: a.signer });
      break;
    case "dispute":
      r = await call("POST", `${P}/dispute-milestone`, { contractId: a.contractId, milestoneIndex: i, signer: a.signer });
      break;
    case "resolve":
      r = await call("POST", `${P}/resolve-milestone-dispute`, { contractId: a.contractId, milestoneIndex: i, disputeResolver: a.signer, distributions: a.distributions });
      break;
    case "withdraw":
      r = await call("POST", `${P}/withdraw-remaining-funds`, { contractId: a.contractId, disputeResolver: a.signer, distributions: a.distributions });
      break;
  }
  if (!r.unsignedTransaction) throw new Error("Trustless Work returned no transaction");
  return r.unsignedTransaction;
}

export async function deployXdr(campaign: number) {
  const r = await call<{ unsignedTransaction?: string }>("POST", `/deployer/${T}`, deployPayload(campaign));
  if (!r.unsignedTransaction) throw new Error("Trustless Work returned no deploy transaction");
  return r.unsignedTransaction;
}

export async function send(signedXdr: string) {
  const r = await call<{ status: string; message?: string; contractId?: string; escrow?: { contractId?: string } }>("POST", "/helper/send-transaction", { signedXdr });
  if (r.status && r.status !== "SUCCESS") throw new Error("Trustless Work: " + (r.message ?? r.status));
  invalidateEscrow();
  return r;
}

/** A one-milestone sandbox escrow whose roles are keys made in a visitor's browser (never sent here). */
export async function sandboxDeployXdr(r: { org: string; approver: string; releaseSigner: string; resolver: string; supplier: string }) {
  const res = await call<{ unsignedTransaction?: string }>("POST", `/deployer/${T}`, {
    signer: r.org,
    engagementId: `whitedon-sandbox-${Date.now().toString(36)}`,
    title: "WhiteDon sandbox · try the roles",
    description: "A $10 testnet escrow whose role keys live only in one visitor's browser.",
    platformFee: 0,
    roles: { approver: r.approver, serviceProvider: r.org, platformAddress: r.org, releaseSigner: r.releaseSigner, disputeResolver: r.resolver },
    milestones: [{ description: "Sandbox delivery: 10 blankets", amount: 10, receiver: r.supplier }],
    trustline: { address: USDC.issuer, symbol: USDC.code },
  });
  if (!res.unsignedTransaction) throw new Error("Trustless Work returned no deploy transaction");
  return res.unsignedTransaction;
}

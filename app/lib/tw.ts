// Trustless Work (milestone escrow) on the server: builds unsigned XDR with the
// official SDK. Signing always happens in the role holder's own wallet; this
// module never signs for approvers, release signers or the dispute resolver.
import "server-only";
import { TrustlessWorkClient, development, formatApiErrorMessage } from "@trustless-work/escrow-js";
import type { MultiReleaseMilestone } from "@trustless-work/escrow-js/types";
import { TUSDC } from "./stellar";
import { APPROVALS_TARGET, PLANS, ROLES, STATUS } from "./milestones";
import { CAMPAIGNS } from "./catalog";
import { store, update } from "./store";
import scfg from "./stellar-config.json";

export const TW_URL = process.env.TRUSTLESS_WORK_API_URL || development;
export const twReady = () => !!process.env.TRUSTLESS_WORK_API_KEY;
let client: TrustlessWorkClient | null = null;
export function tw() {
  if (!twReady()) throw new Error("Trustless Work API anahtarı yok (app/.env.local içinde TRUSTLESS_WORK_API_KEY).");
  client ??= new TrustlessWorkClient({ baseURL: TW_URL, apiKey: process.env.TRUSTLESS_WORK_API_KEY, timeoutMs: 30_000 });
  return client;
}
export const twError = (e: unknown) => {
  try {
    return formatApiErrorMessage(e as never) || (e as Error).message;
  } catch {
    return (e as Error).message ?? String(e);
  }
};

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
  if (!meta || !plan) throw new Error("Bilinmeyen kampanya");
  return {
    signer: ROLES.admin,
    engagementId: `whitedon-${meta.slug}`,
    title: `WhiteDon · ${meta.title}`.slice(0, 80),
    description: `${meta.org} · ${meta.location}. Funds are released per delivery after two independent approvals.`,
    platformFee: 0,
    roles: ROLES,
    milestones: plan.map((m) => ({ description: m.description, status: STATUS.pending, approvalsTarget: APPROVALS_TARGET, amount: m.amount, receiver: m.receiver })),
    trustline: { contractId: TUSDC.sac, symbol: "TUSDC" },
  };
}

// ---------------------------------------------------------------- reads (cached briefly)
export type MilestoneView = {
  index: number;
  description: string;
  amount: number;
  receiver: string;
  status: string;
  evidence: string;
  approvals: { count: number; target: number; by: string[] };
  released: boolean;
  dispute: { open: boolean; reason: string; resolved: boolean } | null;
};
export type EscrowView = {
  contractId: string;
  status: string;
  balance: number;
  deposited: number;
  released: number;
  deposits: { from: string; amount: number; tx?: string; at?: string }[];
  milestones: MilestoneView[];
  events: { kind: string; actor: string | null; tx: string; at: string }[];
};

const num = (v: unknown) => Number(v ?? 0) || 0;
const cache = new Map<string, { at: number; v: EscrowView }>();
export async function getEscrow(contractId: string, maxAgeMs = 8000): Promise<EscrowView> {
  const c = cache.get(contractId);
  if (c && Date.now() - c.at < maxAgeMs) return c.v;
  try {
    const r = tw().rest;
    const [detail, ms, fin] = await Promise.all([r.getEscrow(contractId), r.getEscrowMilestones(contractId), r.getEscrowsFinancial([contractId]).then((x) => (Array.isArray(x) ? x[0] : (x as { data?: unknown[] }).data?.[0]) ?? null).catch(() => null)]);
    const v: EscrowView = {
      contractId,
      status: detail.escrow.status,
      balance: num(detail.escrow.balance),
      deposited: num((fin as { totalDeposited?: string } | null)?.totalDeposited ?? detail.deposits.reduce((s, d) => s + num(d.amount), 0)),
      released: num((fin as { totalReleased?: string } | null)?.totalReleased),
      deposits: detail.deposits.map((d) => ({ from: d.fromAddress, amount: num(d.amount), tx: d.txHash, at: d.ledgerClosedAt })),
      milestones: (ms.milestones as MultiReleaseMilestone[]).map((m, index) => ({
        index,
        description: m.description,
        amount: num(m.amount),
        receiver: m.receiver,
        status: m.status ?? "",
        evidence: m.evidence ?? "",
        approvals: { count: m.approvals?.approvalCount ?? 0, target: m.approvals?.target ?? m.approvalsTarget ?? 1, by: m.approvals?.approvedBy ?? [] },
        released: !!m.released,
        dispute: m.dispute ? { open: m.dispute.isDisputed && !m.dispute.resolved, reason: m.dispute.reason, resolved: m.dispute.resolved } : null,
      })),
      events: detail.events.map((e) => ({ kind: e.kind, actor: e.actor, tx: e.txHash, at: e.ledgerClosedAt })),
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
export type TwAction =
  | { action: "fund"; contractId: string; signer: string; amount: number }
  | { action: "deliver"; contractId: string; signer: string; index: number; evidence: string }
  | { action: "approve"; contractId: string; signer: string; index: number }
  | { action: "release"; contractId: string; signer: string; index: number }
  | { action: "dispute"; contractId: string; signer: string; index: number; reason: string }
  | { action: "resolve"; contractId: string; signer: string; index: number; distributions: { address: string; amount: number }[] }
  | { action: "withdraw"; contractId: string; signer: string; distributions: { address: string; amount: number }[] };

export async function build(a: TwAction): Promise<string> {
  const r = tw().rest;
  const T = "multi-release" as const;
  let out: { unsignedXdr: string };
  switch (a.action) {
    case "fund":
      out = await r.fundEscrow({ contractId: a.contractId, signer: a.signer, amount: a.amount }, T);
      break;
    case "deliver":
      out = await r.changeMilestoneStatus({ contractId: a.contractId, serviceProvider: a.signer, updates: [{ index: a.index, newStatus: STATUS.delivered, newEvidence: a.evidence }] }, T);
      break;
    case "approve":
      out = await r.approveMilestones({ contractId: a.contractId, approver: a.signer, milestoneIndexes: [a.index] }, T);
      break;
    case "release":
      out = await r.releaseMilestones({ contractId: a.contractId, releaseSigner: a.signer, milestoneIndexes: [a.index] });
      break;
    case "dispute":
      out = await r.disputeMilestones({ contractId: a.contractId, signer: a.signer, reason: a.reason, milestoneIndexes: [a.index] });
      break;
    case "resolve":
      out = await r.resolveDispute({ contractId: a.contractId, disputeResolver: a.signer, distributions: a.distributions, milestoneIndexes: [a.index] }, T);
      break;
    case "withdraw":
      out = await r.withdrawRemainingFunds({ contractId: a.contractId, disputeResolver: a.signer, distributions: a.distributions }, T);
      break;
  }
  return out.unsignedXdr;
}

export async function send(signedXdr: string) {
  const r = await tw().rest.sendTransaction(signedXdr);
  invalidateEscrow(r.contractId);
  return r;
}

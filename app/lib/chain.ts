// Shared (browser + server) chain helpers. No secrets here.
import { AnchorProvider, Program, BN } from "@anchor-lang/core";
import { Connection, PublicKey } from "@solana/web3.js";
import idl from "./idl/whitedon.json";
import cfg from "./chain-config.json";

export const PROGRAM_ID = new PublicKey(idl.address);
export const MINT = new PublicKey(cfg.mint);
export const DECIMALS = 6;
export const RPC = process.env.NEXT_PUBLIC_WHITEDON_RPC || cfg.rpc;
export const CHAIN = cfg;

export const explorer = (kind: "tx" | "address", v: string) =>
  `https://explorer.solana.com/${kind}/${v}?cluster=devnet`;

export function campaignPda(id: number) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("campaign"), new BN(id).toArrayLike(Buffer, "le", 8)],
    PROGRAM_ID
  )[0];
}
export function vaultPda(campaign: PublicKey) {
  return PublicKey.findProgramAddressSync([Buffer.from("vault"), campaign.toBuffer()], PROGRAM_ID)[0];
}
export function donationPda(campaign: PublicKey, index: number) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("donation"), campaign.toBuffer(), new BN(index).toArrayLike(Buffer, "le", 8)],
    PROGRAM_ID
  )[0];
}
export function invoicePda(campaign: PublicKey, hash: Uint8Array) {
  return PublicKey.findProgramAddressSync([Buffer.from("invoice"), campaign.toBuffer(), Buffer.from(hash)], PROGRAM_ID)[0];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getProgram(provider: AnchorProvider): any {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return new Program(idl as any, provider);
}

export function connection() {
  return new Connection(RPC, "confirmed");
}

/**
 * Waits for a transaction over plain HTTP. `confirmTransaction` opens a
 * websocket subscription, and RPC websockets drop often on devnet, which
 * web3.js reports as "ws error". Polling never opens a socket.
 */
export async function confirmTx(conn: Connection, sig: string, timeoutMs = 60_000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const { value } = await conn.getSignatureStatuses([sig]);
    const s = value[0];
    if (s?.err) throw new Error(`Transaction failed: ${JSON.stringify(s.err)}`);
    if (s && (s.confirmationStatus === "confirmed" || s.confirmationStatus === "finalized")) return;
    await new Promise((r) => setTimeout(r, 800));
  }
  throw new Error("Devnet is slow to confirm. Check the transaction in the explorer in a moment.");
}

export const toUnits = (usd: number) => new BN(Math.round(usd * 10 ** DECIMALS));
export const fromUnits = (v: { toString(): string } | number) => Number(v.toString()) / 10 ** DECIMALS;
/** Demo exchange rate. The chain keeps test dollars; donors only ever see TL. */
export const TL_PER_USD = 50;
/** Formats a chain amount (test dollars) as Turkish lira, e.g. ₺12.500. TL is always shown whole. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const usd = (n: number, digits = 0) => "₺" + Math.round(n * TL_PER_USD).toLocaleString("tr-TR");
/** TL typed by a donor → test dollars sent to the chain. */
export const fromTl = (tl: number) => Math.round((tl / TL_PER_USD) * 1e6) / 1e6;
/** Test dollars → whole TL, for amount inputs. */
export const toTl = (usdAmount: number) => Math.round(usdAmount * TL_PER_USD);
/** Short, friendly donor id instead of an address: "Bağışçı #A3F2". */
export const donorTag = (k: string) => "Bağışçı #" + k.slice(0, 4).toUpperCase();
export const short = (k: string) => k.slice(0, 4) + "…" + k.slice(-4);

// ---- shapes the API sends to the browser ----
export type CampaignView = {
  id: number;
  pda: string;
  vault: string;
  category: number;
  urgent: boolean;
  title: string;
  goal: number;
  raised: number;
  spent: number;
  donationCount: number;
  invoiceCount: number;
  signers: string[];
  threshold: number;
  auditor: string;
  zakatRaised: number;
};
export type DonationView = { pda: string; campaign: number; donor: string; amount: number; index: number; time: number; kind: "gift" | "zakat" | "faith"; kindId: number };
export type InvoiceView = {
  pda: string;
  campaign: number;
  index: number;
  hash: string;
  payee: string;
  amount: number;
  description: string;
  uri: string;
  status: "pending" | "paid" | "vetoed";
  approvals: number[];
  audited: boolean;
  aiScore: number;
  aiHeld: boolean;
  vetoedBy: string | null;
  time: number;
  /** Off-chain Auditor explanation, if any. */
  note?: AuditNote;
  /** Organiser-entered details (supplier, tax number, invoice no, date), if any. */
  meta?: import("./suppliers").InvoiceMeta;
};
/** One line of the Auditor's report: what was checked and what it found. */
export type AuditCheck = { id: string; label: string; status: "ok" | "warn" | "fail" | "na"; detail: string; points: number };
export type AuditNote = { score: number; hold: boolean; verdict: string; reasons: string[]; mode: "claude" | "gemini" | "rules"; at: number; tx?: string; checks?: AuditCheck[] };
export type BadgeView = { pda: string; owner: string; category: number; claimedAt: number };
export type ChainState = {
  campaigns: CampaignView[];
  donations: DonationView[];
  invoices: InvoiceView[];
  badges: BadgeView[];
  /** Campaigns opened by the campaign agent (presentation data, off chain). */
  extra: import("./catalog").CampaignMeta[];
  fetchedAt: number;
};

export function badgePda(owner: PublicKey, category: number) {
  return PublicKey.findProgramAddressSync([Buffer.from("badge"), owner.toBuffer(), Buffer.from([category])], PROGRAM_ID)[0];
}

export function requiredApprovals(c: CampaignView, inv: InvoiceView) {
  return inv.aiHeld ? c.signers.length : c.threshold;
}

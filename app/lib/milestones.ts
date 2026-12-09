// Demo milestone plans: one Trustless Work multi-release escrow per campaign,
// one milestone per supplier delivery. Amounts are test dollars (TUSDC).
import scfg from "./stellar-config.json";

const S = scfg.accounts;
export type MilestonePlan = { description: string; amount: number; receiver: string; supplier: number };

export const PLANS: Record<number, MilestonePlan[]> = {
  1: [
    { description: "160 family tents (4-person), Ege Camping & Tents", amount: 24000, receiver: S.supplier3, supplier: 2 },
    { description: "1,200 blankets and hygiene kits, Kuzey Textiles", amount: 14000, receiver: S.supplier1, supplier: 0 },
    { description: "30 days of hot meals, Anadolu Food", amount: 12000, receiver: S.supplier2, supplier: 1 },
  ],
  2: [
    { description: "2,400 books and a shelving system", amount: 9000, receiver: S.supplier1, supplier: 0 },
    { description: "Reading corner furniture and installation", amount: 3000, receiver: S.supplier3, supplier: 2 },
  ],
  3: [
    { description: "Roof scaffolding and removal of the old roof", amount: 6000, receiver: S.supplier3, supplier: 2 },
    { description: "New roofing and insulation", amount: 12000, receiver: S.supplier1, supplier: 0 },
  ],
  4: [{ description: "Heated winter shelter units", amount: 8000, receiver: S.supplier3, supplier: 2 }],
  5: [
    { description: "10,000 saplings", amount: 9000, receiver: S.supplier2, supplier: 1 },
    { description: "Planting crew and irrigation", amount: 6000, receiver: S.supplier1, supplier: 0 },
  ],
  6: [
    { description: "Autumn term stipends (40 students)", amount: 12000, receiver: S.org, supplier: -1 },
    { description: "Spring term stipends (40 students)", amount: 12000, receiver: S.org, supplier: -1 },
  ],
};

/**
 * Roles (Trustless Work multi-release escrow), the same for every demo campaign:
 * - serviceProvider: the organisation; marks a delivery done with its evidence (invoice + photo hashes)
 * - approver: independent signer 1; approves the delivery with their own wallet
 * - releaseSigner: independent signer 2; releases the payment with their own wallet
 *   → no payment leaves the escrow without two different people signing
 * - disputeResolver: an independent resolver, not the organisation
 * - platformAddress: WhiteDon admin, platform fee 0%
 * The AI auditor holds no role: it only flags invoices with reasons; humans decide.
 */
export const ROLES = {
  approver: S.signer1,
  serviceProvider: S.org,
  platformAddress: S.platform,
  releaseSigner: S.signer2,
  disputeResolver: S.resolver,
};

export const ROLE_LABEL: Record<string, string> = {
  approver: "Approver",
  serviceProvider: "Charity",
  releaseSigner: "Release signer",
  disputeResolver: "Independent resolver",
  platform: "Platform",
  admin: "Admin",
  observer: "Observer",
};

/** Milestone status strings we write into the escrow. */
export const STATUS = { pending: "Pending", delivered: "Delivered" } as const;

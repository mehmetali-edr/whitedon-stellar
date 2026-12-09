// Demo milestone plans: one Trustless Work multi-release escrow per campaign,
// one milestone per supplier delivery. Amounts are test dollars (TUSDC).
import scfg from "./stellar-config.json";

const S = scfg.accounts;
export type MilestonePlan = { description: string; amount: number; receiver: string; supplier: number };

export const PLANS: Record<number, MilestonePlan[]> = {
  1: [
    { description: "160 aile çadırı (4 kişilik), Ege Kamp ve Çadır", amount: 24000, receiver: S.supplier3, supplier: 2 },
    { description: "1.200 battaniye ve hijyen seti, Kuzey Tekstil", amount: 14000, receiver: S.supplier1, supplier: 0 },
    { description: "30 gün sıcak yemek, Anadolu Gıda", amount: 12000, receiver: S.supplier2, supplier: 1 },
  ],
  2: [
    { description: "2.400 kitap ve raf sistemi", amount: 9000, receiver: S.supplier1, supplier: 0 },
    { description: "Okuma köşesi mobilyası ve kurulum", amount: 3000, receiver: S.supplier3, supplier: 2 },
  ],
  3: [
    { description: "Çatı iskelesi ve eski kaplamanın sökümü", amount: 6000, receiver: S.supplier3, supplier: 2 },
    { description: "Yeni çatı kaplaması ve yalıtım", amount: 12000, receiver: S.supplier1, supplier: 0 },
  ],
  4: [{ description: "Isıtmalı kış barınağı modülleri", amount: 8000, receiver: S.supplier3, supplier: 2 }],
  5: [
    { description: "10.000 fidan", amount: 9000, receiver: S.supplier2, supplier: 1 },
    { description: "Dikim ekibi ve sulama", amount: 6000, receiver: S.supplier1, supplier: 0 },
  ],
  6: [
    { description: "Güz dönemi bursları (40 öğrenci)", amount: 12000, receiver: S.org, supplier: -1 },
    { description: "Bahar dönemi bursları (40 öğrenci)", amount: 12000, receiver: S.org, supplier: -1 },
  ],
};

/**
 * Roles, the same for every demo campaign:
 * - serviceProviders: the organisation, which marks a milestone delivered with its evidence
 * - approvers: two independent signers; each approves with their own wallet (target 2 of 2)
 * - releaseSigners: the same signers (either may release once approvals are in)
 * - disputeResolvers: an independent resolver, not the organisation
 * - platform: WhiteDon admin with a 0% fee
 * The AI auditor holds no role: it only flags invoices with reasons; humans decide.
 */
export const ROLES = {
  approvers: [S.signer1, S.signer2],
  serviceProviders: [S.org],
  platform: S.admin,
  releaseSigners: [S.signer1, S.signer2],
  disputeResolvers: [S.resolver],
  admin: S.org,
  observers: [S.auditor],
};
export const APPROVALS_TARGET = 2;

export const ROLE_TR: Record<string, string> = {
  approver: "Onaylayıcı",
  serviceProvider: "Kuruluş",
  releaseSigner: "Ödemeyi serbest bırakan",
  disputeResolver: "Bağımsız hakem",
  platform: "Platform",
  admin: "Yönetici",
  observer: "Gözlemci",
};

/** Milestone status strings we write into the escrow. */
export const STATUS = { pending: "Bekliyor", delivered: "Teslim edildi" } as const;

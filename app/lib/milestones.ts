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

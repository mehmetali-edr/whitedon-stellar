// Organization verification: shared types and the exact records each signature covers.
// Model: a charity applies by signing its application in its own wallet; WhiteDon's verification
// desk checks the licence off line and approves by signing in its own wallet (the "verifier").
// Both are Stellar transactions whose memo is the sha256 of the record. Until approved, the
// charity's campaigns take no donations.
import scfg from "./stellar-config.json";

export const VERIFIER: string = (scfg.accounts as Record<string, string>).verifier;

export type OrgRecord = {
  name: string;
  wallet: string;
  licenseNo: string;
  authority: string;
  status: "pending" | "verified";
  appliedAt: number;
  applyTx: string;
  verifiedAt?: number;
  verifyTx?: string;
};

export const applicationRecord = (o: { name: string; wallet: string; licenseNo: string; authority: string }) =>
  `whitedon-org-application|${o.name}|${o.wallet}|licence:${o.licenseNo}|authority:${o.authority}`;
export const approvalRecord = (o: { name: string; wallet: string; licenseNo: string; applyTx: string }) =>
  `whitedon-org-verified|${o.name}|${o.wallet}|licence:${o.licenseNo}|application:${o.applyTx}`;

export const isVerified = (orgs: Record<string, OrgRecord> | null | undefined, name: string) => orgs?.[name]?.status === "verified";

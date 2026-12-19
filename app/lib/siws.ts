// Sign in with Stellar: the plain-text message a wallet signs (shared by browser and server).
// The layout follows the Sign-In With X / EIP-4361 shape so a wallet shows it as a sign-in.

export type SiwsFields = { domain: string; address: string; uri: string; nonce: string; issuedAt: string; expiresAt: string };

export const SIWS_STATEMENT = "Sign in to WhiteDon. This only proves you hold this wallet; it moves no funds and costs nothing.";

export function siwsMessage(f: SiwsFields) {
  return [
    `${f.domain} wants you to sign in with your Stellar account:`,
    f.address,
    "",
    SIWS_STATEMENT,
    "",
    `URI: ${f.uri}`,
    "Version: 1",
    "Network: testnet",
    `Nonce: ${f.nonce}`,
    `Issued At: ${f.issuedAt}`,
    `Expiration Time: ${f.expiresAt}`,
  ].join("\n");
}

/** Reads the fields back out of a signed message; null if it is not one of ours. */
export function parseSiws(text: string): SiwsFields | null {
  const lines = text.replace(/\r/g, "").split("\n");
  const head = lines[0]?.match(/^(.+) wants you to sign in with your Stellar account:$/);
  const field = (k: string) => lines.find((l) => l.startsWith(k + ": "))?.slice(k.length + 2).trim() ?? "";
  if (!head || !lines.includes(SIWS_STATEMENT)) return null;
  const f = { domain: head[1], address: (lines[1] ?? "").trim(), uri: field("URI"), nonce: field("Nonce"), issuedAt: field("Issued At"), expiresAt: field("Expiration Time") };
  if (!f.address || !f.nonce || !f.expiresAt) return null;
  return f;
}

/** Roles the server found for a signed-in wallet (read from the escrow roles and the verified-organisation record). */
export type Roles = {
  /** Campaign ids this wallet runs (the escrows' service provider, or the verified organisation's wallet). */
  charity: number[];
  /** Escrow signer roles this wallet holds (approver, release signer, resolver). */
  signer: string[];
  /** Supplier indexes this wallet is (registered suppliers' accounts). */
  supplier: number[];
  /** The verification desk's wallet. */
  desk: boolean;
};
export const NO_ROLES: Roles = { charity: [], signer: [], supplier: [], desk: false };
export const hasAnyRole = (r: Roles) => r.charity.length > 0 || r.signer.length > 0 || r.supplier.length > 0 || r.desk;
export const SIGNER_LABEL: Record<string, string> = { approver: "approver", releaseSigner: "release signer", disputeResolver: "independent resolver" };

// Wallet consent for actions that change state but move no funds (an in-kind pledge, test funds):
// the visitor's wallet signs a short message (or, for wallets that cannot sign messages, a
// transaction that is never submitted). The server checks the signature before it acts.
export type Consent = { message: string; signature?: string; signedXdr?: string };
export const CONSENT_DATA = "whitedon consent";
export const CONSENT_MINUTES = 10;

export function consentMessage(action: string, address: string, detail: string, at = new Date()) {
  return `WhiteDon: ${action}\n${detail}\nWallet: ${address}\nTime: ${at.toISOString()}\nStellar testnet. This signature moves no funds.`;
}

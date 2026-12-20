"use client";
// Gets a wallet ready to give on testnet: account (friendbot), the test USDC trustline (one
// signature in the donor's own wallet) and a demo balance. Shared by every donate button.
import { addDemoTrustlines, signConsent } from "./useStellarWallet";

export type Readiness = { exists: boolean; usdc: number | null; xlm: number };

export async function readiness(address: string): Promise<Readiness> {
  const j = await fetch("/api/stellar/wallet?address=" + encodeURIComponent(address), { cache: "no-store" }).then((r) => r.json()).catch(() => null);
  const w = j?.wallet;
  return { exists: !!w?.exists, usdc: w?.usdc ?? null, xlm: w?.xlm ?? 0 };
}

/** Wallet confirmation, then friendbot + trustline (signed by the donor) + test USDC. Returns the faucet's first tx hash. */
export async function loadDemoBalance(_address?: string) {
  const consent = await signConsent("Get free test funds", "Send test XLM, mock gold and test USDC to this wallet.");
  const address = consent.address;
  const call = () => fetch("/api/stellar/faucet", { method: "POST", body: JSON.stringify({ address, consent }) }).then((r) => r.json());
  let r = await call();
  if (r.error) throw new Error(r.error);
  if (r.step === "trust") {
    await addDemoTrustlines();
    r = await call();
    if (r.error) throw new Error(r.error);
  }
  return r.txs?.[0] as string | undefined;
}

/** Plain words for the errors a donor can hit. */
export function friendly(e: unknown) {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/trustline|could not be validated|op_no_trust|no_trust/i.test(m)) return "Your wallet cannot hold test USDC yet. Click \"Get test USDC\" first: one signature adds it, then you can donate.";
  if (/underfunded|insufficient|balance/i.test(m)) return "Not enough test USDC in this wallet. Click \"Get test USDC\" for a free demo balance.";
  if (/not found|does not exist|account.*exist|op_no_source/i.test(m)) return "This wallet is not on Stellar testnet yet. Click \"Get test USDC\" to create it with a demo balance.";
  if (/declined access|not allowed|not connected/i.test(m)) return "Your wallet has not allowed WhiteDon yet. Click Connect wallet, approve the site in your wallet, then try again.";
  if (/user (rejected|declined|cancel)|rejected (this|the) request|request (was )?rejected|user closed|closed the modal/i.test(m)) return "The signature was cancelled in your wallet. Nothing was sent.";
  if (/network|passphrase/i.test(m) && !/Trustless/i.test(m)) return "Your wallet seems to be on another network. Switch it to Testnet (in Freighter: Settings → Network → Test Net), then try again. (" + m + ")";
  if (/Too many requests/i.test(m)) return m;
  if (/Trustless Work \d+|status code|Request failed/i.test(m)) return "The escrow service did not accept this transaction. Check that your wallet is on testnet and try again.";
  return m;
}

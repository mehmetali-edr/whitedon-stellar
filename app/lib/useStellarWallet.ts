"use client";
// The visitor's own Stellar wallet (Freighter, xBull, Albedo, Lobstr… via Stellar Wallets Kit).
// Every signature happens in the wallet; the server never holds the visitor's keys.
import { useSyncExternalStore } from "react";
import { Asset, Horizon, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import type { xdr } from "@stellar/stellar-sdk";
import { HORIZON, PASSPHRASE, USDC, TXAU, buildCall, submitSigned } from "./stellar";
type xdrArgs = xdr.ScVal[];

type Kit = typeof import("@creit.tech/stellar-wallets-kit/sdk").StellarWalletsKit;
let kit: Kit | null = null;
let address: string | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const SAVE = "whitedon-stellar-wallet";

async function getKit(): Promise<Kit> {
  if (kit) return kit;
  const [{ StellarWalletsKit }, { defaultModules }, { Networks }] = await Promise.all([
    import("@creit.tech/stellar-wallets-kit/sdk"),
    import("@creit.tech/stellar-wallets-kit/modules/utils"),
    import("@creit.tech/stellar-wallets-kit/types"),
  ]);
  StellarWalletsKit.init({ modules: defaultModules(), network: Networks.TESTNET });
  kit = StellarWalletsKit;
  return kit;
}

export async function connectWallet() {
  const k = await getKit();
  const r = await k.authModal();
  address = r.address;
  localStorage.setItem(SAVE, address);
  emit();
  return address;
}

export async function disconnectWallet() {
  try {
    await (await getKit()).disconnect();
  } catch {}
  address = null;
  localStorage.removeItem(SAVE);
  emit();
}

/** Before asking the wallet to sign: it must be on testnet and still connected to this site. */
async function preflight() {
  if (!address) throw new Error("Connect your wallet first.");
  const k = await getKit();
  try {
    const n = await k.getNetwork();
    if (n?.networkPassphrase && n.networkPassphrase !== PASSPHRASE)
      throw new Error(`WRONG_NETWORK: Your wallet is on ${/Public Global/.test(n.networkPassphrase) ? "Mainnet" : "another network"}. Switch it to Testnet (in Freighter: Settings → Network → Test Net), then try again.`);
  } catch (e) {
    if (String((e as Error)?.message).startsWith("WRONG_NETWORK")) throw new Error((e as Error).message.slice(15));
    // some wallets cannot report their network; signing will still check the passphrase
  }
  try {
    const r = await k.getAddress();
    if (r?.address && r.address !== address) {
      address = r.address;
      localStorage.setItem(SAVE, address);
      emit();
    }
  } catch {
    throw new Error("Your wallet is not connected to this site any more. Click Connect wallet, approve WhiteDon, then try again.");
  }
  return k;
}

/** Signs with the visitor's wallet and submits. */
export async function signAndSend(unsignedXdr: string) {
  const k = await preflight();
  const { signedTxXdr } = await k.signTransaction(unsignedXdr, { networkPassphrase: PASSPHRASE, address: address! });
  return submitSigned(signedTxXdr);
}

/** Signs only (the caller submits, e.g. through Trustless Work's send endpoint). */
export async function signOnly(unsignedXdr: string) {
  const k = await preflight();
  const { signedTxXdr } = await k.signTransaction(unsignedXdr, { networkPassphrase: PASSPHRASE, address: address! });
  return signedTxXdr;
}

/** Calls a contract method as the connected wallet (one signature). */
export async function invoke(contractId: string, method: string, args: xdrArgs) {
  if (!address) throw new Error("Connect your wallet first.");
  const tx = await buildCall(address, contractId, method, args);
  return signAndSend(tx.toXDR());
}

/** One signature: trustlines for the demo assets (mock gold + test dollars). */
export async function addDemoTrustlines() {
  const k = await preflight();
  const acct = await new Horizon.Server(HORIZON).loadAccount(address!);
  const tx = new TransactionBuilder(acct, { fee: "10000", networkPassphrase: PASSPHRASE })
    .addOperation(Operation.changeTrust({ asset: new Asset("TXAU", TXAU.issuer) }))
    .addOperation(Operation.changeTrust({ asset: new Asset(USDC.code, USDC.issuer) }))
    .setTimeout(120)
    .build();
  const { signedTxXdr } = await k.signTransaction(tx.toXDR(), { networkPassphrase: PASSPHRASE, address: address! });
  const res = await new Horizon.Server(HORIZON).submitTransaction(TransactionBuilder.fromXDR(signedTxXdr, PASSPHRASE));
  return { hash: res.hash };
}

function subscribe(f: () => void) {
  subs.add(f);
  if (address === null && typeof localStorage !== "undefined") {
    const saved = localStorage.getItem(SAVE);
    if (saved) {
      address = saved;
      queueMicrotask(emit);
      // re-select the wallet the kit remembers, silently
      getKit().catch(() => {});
    }
  }
  return () => subs.delete(f);
}

/** The wallet's network passphrase, or null if the wallet can't tell (no popup). */
export async function walletNetwork(): Promise<string | null> {
  if (!address) return null;
  try {
    const n = await (await getKit()).getNetwork();
    return n?.networkPassphrase ?? null;
  } catch {
    return null;
  }
}

/** If the visitor switched account inside Freighter, follow it (silent: never opens a popup). */
export async function syncWalletAccount() {
  if (!address) return;
  try {
    const k = await getKit();
    if (k.selectedModule?.productId !== "freighter") return;
    const f = await import("@stellar/freighter-api");
    const allowed = await f.isAllowed();
    if (!allowed?.isAllowed) return;
    const r = await f.getAddress();
    if (r?.address && r.address !== address) {
      address = r.address;
      localStorage.setItem(SAVE, address);
      emit();
    }
  } catch {}
}

/** The connected address outside React (falls back to the saved one before the first render). */
export const getAddress = () => address ?? (typeof localStorage !== "undefined" ? localStorage.getItem(SAVE) : null);

export function useStellarWallet() {
  const addr = useSyncExternalStore(subscribe, () => address, () => null);
  return { address: addr, connect: connectWallet, disconnect: disconnectWallet };
}

/** Signs a plain message in the wallet (SEP-53 where the wallet supports it). Returns base64/hex signature, or null if the wallet cannot sign messages. */
export async function signMessageInWallet(message: string): Promise<string | null> {
  const k = await preflight();
  try {
    const r = await k.signMessage(message, { networkPassphrase: PASSPHRASE, address: address! });
    const s = r?.signedMessage as unknown;
    if (!s) return null;
    if (typeof s === "string") return s;
    // some wallet versions hand back bytes
    const bytes = s instanceof Uint8Array ? s : new Uint8Array((s as { data?: number[] }).data ?? []);
    return bytes.length ? btoa(String.fromCharCode(...bytes)) : null;
  } catch (e) {
    const m = String((e as Error)?.message ?? e);
    if (/not support|not implemented|unsupported|not available|does not have/i.test(m)) return null;
    throw e;
  }
}

/** The connected address; opens the Connect wallet window first when none is connected (then the action carries on). */
export async function ensureWallet(): Promise<string> {
  if (address) return address;
  const saved = typeof localStorage !== "undefined" ? localStorage.getItem(SAVE) : null;
  if (saved) {
    address = saved;
    emit();
    return saved;
  }
  const a = await connectWallet();
  if (!a) throw new Error("Connect your wallet first.");
  return a;
}

/** Asks the wallet to confirm an action that moves no funds (a message signature; a never-submitted transaction for wallets that cannot sign messages). */
export async function signConsent(action: string, detail: string): Promise<import("./consent").Consent & { address: string }> {
  const who = await ensureWallet();
  const { consentMessage, CONSENT_DATA } = await import("./consent");
  const message = consentMessage(action, who, detail);
  const signature = await signMessageInWallet(message);
  if (signature) return { address: who, message, signature };
  const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(message)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const { Account } = await import("@stellar/stellar-sdk");
  const tx = new TransactionBuilder(new Account(who, "-1"), { fee: "100", networkPassphrase: PASSPHRASE })
    .addOperation(Operation.manageData({ name: CONSENT_DATA, value: digest }))
    .setTimeout(600)
    .build();
  return { address: who, message, signedXdr: await signOnly(tx.toXDR()) };
}

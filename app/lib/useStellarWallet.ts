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

/** Signs with the visitor's wallet and submits. */
export async function signAndSend(unsignedXdr: string) {
  if (!address) throw new Error("Connect your wallet first.");
  const k = await getKit();
  const { signedTxXdr } = await k.signTransaction(unsignedXdr, { networkPassphrase: PASSPHRASE, address });
  return submitSigned(signedTxXdr);
}

/** Signs only (the caller submits, e.g. through Trustless Work's send endpoint). */
export async function signOnly(unsignedXdr: string) {
  if (!address) throw new Error("Connect your wallet first.");
  const k = await getKit();
  const { signedTxXdr } = await k.signTransaction(unsignedXdr, { networkPassphrase: PASSPHRASE, address });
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
  if (!address) throw new Error("Connect your wallet first.");
  const acct = await new Horizon.Server(HORIZON).loadAccount(address);
  const tx = new TransactionBuilder(acct, { fee: "10000", networkPassphrase: PASSPHRASE })
    .addOperation(Operation.changeTrust({ asset: new Asset("TXAU", TXAU.issuer) }))
    .addOperation(Operation.changeTrust({ asset: new Asset(USDC.code, USDC.issuer) }))
    .setTimeout(120)
    .build();
  const k = await getKit();
  const { signedTxXdr } = await k.signTransaction(tx.toXDR(), { networkPassphrase: PASSPHRASE, address });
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

/** The connected address outside React (falls back to the saved one before the first render). */
export const getAddress = () => address ?? (typeof localStorage !== "undefined" ? localStorage.getItem(SAVE) : null);

export function useStellarWallet() {
  const addr = useSyncExternalStore(subscribe, () => address, () => null);
  return { address: addr, connect: connectWallet, disconnect: disconnectWallet };
}

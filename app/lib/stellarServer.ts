// Server-only Stellar helpers: testnet demo keys, faucet minting, cached reads.
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { Horizon, Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { HORIZON, PASSPHRASE, SCFG, TUSDC, TXAU, ZAKAT_ID, GRAMS_PER_OZ, a, buildCall, fromUnits, readContract, toUnits, type Hawl, type ZakatReceipt } from "./stellar";

const KEYS_FILE = path.resolve(process.cwd(), "..", ".keys", "stellar-secrets.json");
let secrets: Record<string, string> | null = null;
/** Testnet-only demo keys: STELLAR_KEYS env (JSON) when hosted, ../.keys locally. */
export function stellarKey(name: string): Keypair {
  if (!secrets) secrets = process.env.STELLAR_KEYS ? JSON.parse(process.env.STELLAR_KEYS) : JSON.parse(fs.readFileSync(KEYS_FILE, "utf8"));
  const s = secrets![name];
  if (!s) throw new Error(`Missing testnet key "${name}"`);
  return Keypair.fromSecret(s);
}

export const horizon = () => new Horizon.Server(HORIZON);

/** Signs and submits a contract call as one of the server's own testnet accounts (admin only). */
export async function invokeAs(name: string, contractId: string, method: string, args: Parameters<typeof buildCall>[3]) {
  const kp = stellarKey(name);
  const tx = await buildCall(kp.publicKey(), contractId, method, args);
  tx.sign(kp);
  const { submitSigned } = await import("./stellar");
  return submitSigned(tx.toXDR());
}

// ---------------------------------------------------------------- gold price (Reflector)
let priceCache: { at: number; v: GoldPrice } | null = null;
export type GoldPrice = { usdPerGram: number; usdPerOz: number; at: number; source: "reflector" | "fallback" };
export async function goldPrice(): Promise<GoldPrice> {
  if (priceCache && Date.now() - priceCache.at < 60_000) return priceCache.v;
  let v: GoldPrice;
  try {
    const r = await readContract<{ price: bigint; timestamp: bigint } | null>(SCFG.reflector.fxOracle, "lastprice", [a.otherAsset(SCFG.reflector.asset)]);
    if (!r) throw new Error("no price");
    const oz = Number(r.price) / 10 ** SCFG.reflector.decimals;
    v = { usdPerOz: oz, usdPerGram: oz / GRAMS_PER_OZ, at: Number(r.timestamp), source: "reflector" };
  } catch {
    // clearly labelled fixed demo price, used only if the oracle can't be read
    v = { usdPerOz: 3750, usdPerGram: 3750 / GRAMS_PER_OZ, at: Math.floor(Date.now() / 1000), source: "fallback" };
  }
  priceCache = { at: Date.now(), v };
  return v;
}

// ---------------------------------------------------------------- wallet view
export type WalletView = {
  address: string;
  exists: boolean;
  xlm: number;
  txau: number | null; // null = no trustline yet
  tusdc: number | null;
  hawl: Hawl | null;
  secondsLeft: number | null;
  hawlSecs: number;
  receipts: ZakatReceipt[];
};

export async function walletView(address: string): Promise<WalletView> {
  const v: WalletView = { address, exists: false, xlm: 0, txau: null, tusdc: null, hawl: null, secondsLeft: null, hawlSecs: SCFG.hawlSecs, receipts: [] };
  try {
    const acct = await horizon().loadAccount(address);
    v.exists = true;
    for (const b of acct.balances) {
      if (b.asset_type === "native") v.xlm = Number(b.balance);
      else if ("asset_code" in b && b.asset_issuer === TXAU.issuer && b.asset_code === "TXAU") v.txau = Number(b.balance);
      else if ("asset_code" in b && b.asset_issuer === TUSDC.issuer && b.asset_code === "TUSDC") v.tusdc = Number(b.balance);
    }
  } catch {
    return v;
  }
  const [hawl, secs] = await Promise.all([
    readContract<{ start: bigint; madhhab: number; year: number } | null>(ZAKAT_ID, "hawl", [a.addr(address)]).catch(() => null),
    readContract<bigint>(ZAKAT_ID, "hawl_secs").catch(() => BigInt(SCFG.hawlSecs)),
  ]);
  v.hawlSecs = Number(secs);
  if (hawl) {
    v.hawl = { start: Number(hawl.start), madhhab: hawl.madhhab as Hawl["madhhab"], year: hawl.year };
    if (v.hawl.start) v.secondsLeft = Number(await readContract<bigint>(ZAKAT_ID, "seconds_left", [a.addr(address)]).catch(() => BigInt(0)));
    const rs = await Promise.all(
      Array.from({ length: v.hawl.year }, (_, i) =>
        readContract<{ year: number; token: string; zakat: bigint; sadaqah: bigint; paid_at: bigint; splits: number } | null>(ZAKAT_ID, "receipt", [a.addr(address), a.u32(i + 1)]).catch(() => null)
      )
    );
    v.receipts = rs.filter(Boolean).map((r) => ({ year: r!.year, token: r!.token, zakat: fromUnits(r!.zakat), sadaqah: fromUnits(r!.sadaqah), paid_at: Number(r!.paid_at), splits: r!.splits })).reverse();
  }
  return v;
}

// ---------------------------------------------------------------- faucet
const given = new Map<string, number>();
/** Testnet XLM (friendbot) + demo assets for a visitor's own wallet. */
export async function faucet(address: string) {
  const h = horizon();
  let exists = true;
  try {
    await h.loadAccount(address);
  } catch {
    exists = false;
  }
  if (!exists) {
    const r = await fetch(`https://friendbot.stellar.org/?addr=${encodeURIComponent(address)}`);
    if (!r.ok) throw new Error("Friendbot test XLM veremedi, birazdan tekrar dene.");
  }
  const w = await walletView(address);
  if (w.txau === null || w.tusdc === null) return { step: "trust" as const };
  if (Date.now() - (given.get(address) ?? 0) < 10 * 60_000) return { step: "done" as const, note: "Bu cüzdana az önce yüklendi." };
  given.set(address, Date.now());
  // 100 g mock gold + 1,000 test dollars
  const txs = [];
  if (w.txau < 100) txs.push((await invokeAs("admin", TXAU.sac, "mint", [a.addr(address), a.i128(toUnits(100 - w.txau))])).hash);
  if (w.tusdc < 1000) txs.push((await invokeAs("admin", TUSDC.sac, "mint", [a.addr(address), a.i128(toUnits(1000 - w.tusdc))])).hash);
  return { step: "done" as const, txs };
}

export { PASSPHRASE, TransactionBuilder };

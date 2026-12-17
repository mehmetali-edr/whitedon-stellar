// Server-only Stellar helpers: testnet demo keys, faucet minting, cached reads.
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { Asset, Horizon, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { HORIZON, PASSPHRASE, SCFG, USDC, TXAU, ZAKAT_ID, GRAMS_PER_OZ, a, buildCall, fromUnits, readContract, toUnits, type Hawl, type ZakatReceipt } from "./stellar";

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
/** Silver per gram from the same Reflector FX oracle (XAG); a labelled fallback if it cannot be read. */
let silverCache: { at: number; v: GoldPrice } | null = null;
export async function silverPrice(): Promise<GoldPrice> {
  if (silverCache && Date.now() - silverCache.at < 60_000) return silverCache.v;
  let v: GoldPrice;
  try {
    const r = await readContract<{ price: bigint; timestamp: bigint } | null>(SCFG.reflector.fxOracle, "lastprice", [a.otherAsset("XAG")]);
    if (!r) throw new Error("no price");
    const oz = Number(r.price) / 10 ** SCFG.reflector.decimals;
    v = { usdPerOz: oz, usdPerGram: oz / GRAMS_PER_OZ, at: Number(r.timestamp), source: "reflector" };
  } catch {
    v = { usdPerOz: 45, usdPerGram: 45 / GRAMS_PER_OZ, at: Math.floor(Date.now() / 1000), source: "fallback" };
  }
  silverCache = { at: Date.now(), v };
  return v;
}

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
  usdc: number | null;
  hawl: Hawl | null;
  secondsLeft: number | null;
  hawlSecs: number;
  receipts: ZakatReceipt[];
};

export async function walletView(address: string): Promise<WalletView> {
  const v: WalletView = { address, exists: false, xlm: 0, txau: null, usdc: null, hawl: null, secondsLeft: null, hawlSecs: SCFG.hawlSecs, receipts: [] };
  try {
    const acct = await horizon().loadAccount(address);
    v.exists = true;
    for (const b of acct.balances) {
      if (b.asset_type === "native") v.xlm = Number(b.balance);
      else if ("asset_code" in b && b.asset_issuer === TXAU.issuer && b.asset_code === "TXAU") v.txau = Number(b.balance);
      else if ("asset_code" in b && b.asset_issuer === USDC.issuer && b.asset_code === USDC.code) v.usdc = Number(b.balance);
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
    if (!r.ok) throw new Error("Friendbot could not send test XLM; try again in a moment.");
  }
  const w = await walletView(address);
  if (w.txau === null || w.usdc === null) return { step: "trust" as const };
  if (Date.now() - (given.get(address) ?? 0) < 10 * 60_000) return { step: "done" as const, note: "This wallet was topped up a moment ago." };
  given.set(address, Date.now());
  // 100 g mock gold + 400 Circle testnet USDC (bought on the testnet DEX with the admin's friendbot XLM)
  const txs = [];
  if (w.txau < 100) txs.push((await invokeAs("admin", TXAU.sac, "mint", [a.addr(address), a.i128(toUnits(100 - w.txau))])).hash);
  if (w.usdc < 400) txs.push(await buyUsdcFor(address, Math.round((400 - w.usdc) * 1e7) / 1e7));
  return { step: "done" as const, txs };
}

/** Admin swaps testnet XLM for Circle testnet USDC on the DEX and sends it to `to`. */
export async function buyUsdcFor(to: string, amount: number) {
  const h = horizon();
  const admin = stellarKey("admin");
  let acct = await h.loadAccount(admin.publicKey());
  const xlm = Number(acct.balances.find((b) => b.asset_type === "native")?.balance ?? 0);
  if (xlm < 1500) {
    // top up: a fresh friendbot account merged into admin (testnet only)
    const tmp = Keypair.random();
    const fb = await fetch(`https://friendbot.stellar.org/?addr=${tmp.publicKey()}`);
    if (fb.ok) {
      const t = await h.loadAccount(tmp.publicKey());
      const merge = new TransactionBuilder(t, { fee: "10000", networkPassphrase: PASSPHRASE }).addOperation(Operation.accountMerge({ destination: admin.publicKey() })).setTimeout(60).build();
      merge.sign(tmp);
      await h.submitTransaction(merge);
      acct = await h.loadAccount(admin.publicKey());
    }
  }
  const tx = new TransactionBuilder(acct, { fee: "10000", networkPassphrase: PASSPHRASE })
    .addOperation(Operation.pathPaymentStrictReceive({ sendAsset: Asset.native(), sendMax: String(Math.ceil(amount * 2)), destination: to, destAsset: new Asset(USDC.code, USDC.issuer), destAmount: amount.toFixed(7), path: [] }))
    .setTimeout(60)
    .build();
  tx.sign(admin);
  return (await h.submitTransaction(tx)).hash;
}

export { PASSPHRASE, TransactionBuilder };

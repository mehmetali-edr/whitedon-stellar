// Shared (browser + server) Stellar helpers. No secrets here.
import {
  Account,
  Address,
  Contract,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  rpc,
  xdr,
  type Transaction,
} from "@stellar/stellar-sdk";
import cfg from "./stellar-config.json";

export const SCFG = cfg;
export const RPC_URL = process.env.NEXT_PUBLIC_STELLAR_RPC || cfg.rpc;
export const HORIZON = cfg.horizon;
export const PASSPHRASE = cfg.networkPassphrase;
export const ZAKAT_ID = process.env.NEXT_PUBLIC_STELLAR_CONTRACT_ID || cfg.zakatContract;
export const TXAU = cfg.tokens.TXAU;
export const TUSDC = cfg.tokens.TUSDC;
export const DEC = 7;
export const GRAMS_PER_OZ = 31.1034768;
export const NISAB_GOLD_G = 85;

export const server = () => new rpc.Server(RPC_URL);
export const expert = (kind: "tx" | "account" | "contract", id: string) =>
  `https://stellar.expert/explorer/testnet/${kind}/${id}`;

export const toUnits = (n: number) => BigInt(Math.round(n * 10 ** DEC));
export const fromUnits = (v: bigint | string | number) => Number(v) / 10 ** DEC;

export type Madhhab = 0 | 1 | 2;
export const MADHHABS: { id: Madhhab; label: string; rule: string }[] = [
  { id: 0, label: "Hanefi", rule: "Yalnızca yılın başı ve sonu önemli; yıl içinde nisabın altına inmek havli bozmaz (tamamen sıfırlanmadıkça)." },
  { id: 1, label: "Şafii", rule: "Yıl içinde nisabın altına inilirse havl yeniden başlar." },
  { id: 2, label: "Hanbeli", rule: "Yıl içinde nisabın altına inilirse havl yeniden başlar." },
];

export type Hawl = { start: number; madhhab: Madhhab; year: number };
export type ZakatReceipt = { year: number; token: string; zakat: number; sadaqah: number; paid_at: number; splits: number };
export type SplitIn = { to: string; amount: number; kind: 0 | 1 };

// A funded testnet account used only as the source of read-only simulations.
const READER = cfg.accounts.admin;

/** Simulates a read-only contract call and returns the decoded result. */
export async function readContract<T = unknown>(contractId: string, method: string, args: xdr.ScVal[] = []): Promise<T> {
  const tx = new TransactionBuilder(new Account(READER, "0"), { fee: "100", networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await server().simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(contractError(sim.error));
  return (sim.result ? scValToNative(sim.result.retval) : undefined) as T;
}

/** Builds and prepares (simulate + footprint) a contract call for `source` to sign. */
export async function buildCall(source: string, contractId: string, method: string, args: xdr.ScVal[]): Promise<Transaction> {
  const s = server();
  const acct = await s.getAccount(source);
  const tx = new TransactionBuilder(acct, { fee: "1000000", networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(120)
    .build();
  try {
    return await s.prepareTransaction(tx);
  } catch (e) {
    throw new Error(contractError(String((e as Error).message ?? e)));
  }
}

/** Sends a signed transaction XDR and waits until it lands. Returns hash + return value. */
export async function submitSigned(signedXdr: string) {
  const s = server();
  const tx = TransactionBuilder.fromXDR(signedXdr, PASSPHRASE);
  const sent = await s.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error("Ağ işlemi reddetti (" + sent.hash + ")");
  for (let i = 0; i < 40; i++) {
    const r = await s.getTransaction(sent.hash);
    if (r.status === "SUCCESS") return { hash: sent.hash, value: r.returnValue ? scValToNative(r.returnValue) : undefined };
    if (r.status === "FAILED") throw new Error("İşlem zincirde başarısız oldu: " + sent.hash);
    await new Promise((res) => setTimeout(res, 1500));
  }
  throw new Error("Test ağı yavaş. İşlemi birazdan stellar.expert'te kontrol et: " + sent.hash);
}

// ---------------------------------------------------------------- argument encoders
export const a = {
  addr: (v: string) => new Address(v).toScVal(),
  i128: (v: bigint) => nativeToScVal(v, { type: "i128" }),
  u32: (v: number) => nativeToScVal(v, { type: "u32" }),
  u64: (v: number | bigint) => nativeToScVal(BigInt(v), { type: "u64" }),
  bool: (v: boolean) => nativeToScVal(v),
  splits: (list: SplitIn[]) =>
    xdr.ScVal.scvVec(
      list.map((s) =>
        // struct fields are encoded as a map with keys in alphabetical order
        xdr.ScVal.scvMap([
          new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("amount"), val: nativeToScVal(toUnits(s.amount), { type: "i128" }) }),
          new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("kind"), val: nativeToScVal(s.kind, { type: "u32" }) }),
          new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("to"), val: new Address(s.to).toScVal() }),
        ])
      )
    ),
  /** Reflector asset: Asset::Other(Symbol). */
  otherAsset: (sym: string) => xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(sym)]),
};

const ERRORS: Record<number, string> = {
  1: "Havl başlamamış.",
  2: "Havl henüz dolmadı.",
  3: "Niyet onayı olmadan zekât ödenmez.",
  4: "Beyan edilen varlık nisabın altında.",
  5: "Geçersiz tutar.",
  6: "Ödemede zekât payı yok.",
  7: "Havl zaten başlamış.",
  8: "Geçersiz ayar.",
};
export function contractError(msg: string) {
  const m = /Error\(Contract, #(\d+)\)/.exec(msg);
  if (m && ERRORS[Number(m[1])]) return ERRORS[Number(m[1])];
  return msg.length > 220 ? msg.slice(0, 220) + "…" : msg;
}

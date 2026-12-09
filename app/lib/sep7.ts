// "Donate from your phone" with a SEP-7 transaction request (web+stellar:tx).
// The escrow is a contract (C...) address, which a classic SEP-7 `pay` request cannot pay into, so
// we build the Trustless Work fund transaction for the donor's own address and hand it to their
// wallet as `web+stellar:tx?xdr=…&callback=url:…`. The wallet shows it, the donor signs, and the
// wallet POSTs the signed XDR to our callback, which checks it is exactly the transaction we built
// before submitting it. The server never signs.
import "server-only";
import { randomBytes } from "node:crypto";
import { StrKey, TransactionBuilder } from "@stellar/stellar-sdk";
import { metaById } from "./catalog";
import { PASSPHRASE } from "./stellar";
import { store, update } from "./store";
import { addLog, build, escrowIds, send } from "./tw";

export type Sep7Req = { id: string; campaign: number; contractId: string; donor: string; amount: number; hash: string; at: number; status: "waiting" | "done" | "failed"; tx?: string; error?: string };
const KEY = "sep7";

export async function createRequest(campaign: number, donor: string, amount: number, origin: string) {
  const meta = metaById(campaign);
  if (!meta) throw new Error("Unknown campaign.");
  if (!StrKey.isValidEd25519PublicKey(donor)) throw new Error("Enter your wallet's public address (G…).");
  if (!(amount >= 1 && amount <= 100000)) throw new Error("Enter an amount between 1 and 100,000.");
  const contractId = (await escrowIds())[String(campaign)];
  if (!contractId) throw new Error("This campaign has no escrow yet.");
  const xdr = await build({ action: "fund", contractId, signer: donor, amount } as Parameters<typeof build>[0]);
  const hash = Buffer.from(TransactionBuilder.fromXDR(xdr, PASSPHRASE).hash()).toString("hex");
  const id = randomBytes(9).toString("base64url");
  const req: Sep7Req = { id, campaign, contractId, donor, amount, hash, at: Date.now(), status: "waiting" };
  await update<Sep7Req[]>(KEY, [], (l) => {
    l.push(req);
    if (l.length > 60) l.splice(0, l.length - 60);
  });
  const msg = `WhiteDon: give ${amount} USDC to "${meta.title}". It waits in the campaign's escrow until a delivery is approved.`.slice(0, 300);
  const uri =
    "web+stellar:tx?xdr=" + encodeURIComponent(xdr) +
    "&callback=" + encodeURIComponent("url:" + origin + "/api/sep7/callback?id=" + id) +
    "&network_passphrase=" + encodeURIComponent(PASSPHRASE) +
    "&msg=" + encodeURIComponent(msg);
  return { id, uri, xdr };
}

export async function getRequest(id: string) {
  return ((await store.get<Sep7Req[]>(KEY)) ?? []).find((r) => r.id === id) ?? null;
}

async function setStatus(id: string, patch: Partial<Sep7Req>) {
  await update<Sep7Req[]>(KEY, [], (l) => {
    const r = l.find((x) => x.id === id);
    if (r) Object.assign(r, patch);
  });
}

/** The wallet's callback: only the exact transaction we built (same hash), signed by the donor. */
export async function complete(id: string, signedXdr: string) {
  const req = await getRequest(id);
  if (!req) throw new Error("Unknown or expired request.");
  if (req.status === "done") return req;
  let hash = "";
  try {
    hash = Buffer.from(TransactionBuilder.fromXDR(signedXdr, PASSPHRASE).hash()).toString("hex");
  } catch {
    throw new Error("Could not read the transaction.");
  }
  if (hash !== req.hash) throw new Error("This is not the transaction that was requested.");
  try {
    await send(signedXdr);
  } catch (e) {
    await setStatus(id, { status: "failed", error: (e as Error).message.slice(0, 200) });
    throw e;
  }
  await addLog({ campaign: req.campaign, contractId: req.contractId, action: "fund", actor: req.donor, tx: hash, at: Math.floor(Date.now() / 1000), amount: req.amount, reason: "sep7" });
  await setStatus(id, { status: "done", tx: hash });
  return { ...req, status: "done" as const, tx: hash };
}

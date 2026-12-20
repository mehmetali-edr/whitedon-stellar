// Sign in with Stellar, server side. No accounts and no passwords: the wallet signs a short message
// (with a nonce the server made and an expiry), the server checks the ed25519 signature against the
// Stellar address and sets an httpOnly session cookie holding the address, signed with a server
// secret. Wallets that cannot sign messages sign a challenge transaction instead (SEP-10 style: a
// manageData operation carrying the nonce, never submitted). Roles are not stored in the cookie;
// they are read from the escrow roles and the verified-organisation record on every request.
import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Account, Keypair, Operation, StrKey, TransactionBuilder, type Transaction } from "@stellar/stellar-sdk";
import { CAMPAIGNS } from "./catalog";
import { ROLES } from "./milestones";
import { listOrgs } from "./orgs";
import { VERIFIER } from "./orgTypes";
import { PASSPHRASE } from "./stellar";
import { SUPPLIERS } from "./suppliers";
import { NO_ROLES, SIGNER_LABEL, parseSiws, siwsMessage, type Roles } from "./siws";
import { CONSENT_DATA, CONSENT_MINUTES } from "./consent";

const COOKIE = "wd_session";
const SESSION_HOURS = 8;
const NONCE_MINUTES = 10;
const AUTH_DATA = "whitedon auth";

let secret: Buffer | null = null;
/** SESSION_SECRET when set; otherwise derived from secrets the deployment already has; in local dev, random per process. */
function key() {
  if (secret) return secret;
  const base = process.env.SESSION_SECRET || process.env.TRUSTLESS_WORK_API_KEY || process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  secret = base ? createHash("sha256").update("whitedon-session:").update(base).digest() : randomBytes(32);
  return secret;
}
const mac = (s: string) => createHmac("sha256", key()).update(s).digest("base64url");
const hmacHex = (s: string) => createHmac("sha256", key()).update(s).digest("hex").slice(0, 16);
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const validAddress = (a: unknown): a is string => typeof a === "string" && StrKey.isValidEd25519PublicKey(a);

/** The message (and the fallback challenge transaction) for this wallet to sign. The nonce carries its own MAC, so the server keeps no state. */
export function challenge(address: string, origin: string) {
  const now = new Date();
  const exp = new Date(Math.floor((now.getTime() + NONCE_MINUTES * 60_000) / 1000) * 1000); // whole seconds: the fallback transaction carries it as maxTime
  // Alphanumeric only (some wallets refuse other characters): 16 random hex characters, then 16 of their MAC.
  const r = randomBytes(8).toString("hex");
  const nonce = r + hmacHex(`${r}|${address}|${exp.toISOString()}`);
  const u = new URL(origin);
  const fields = { domain: u.host, address, uri: u.origin, nonce, issuedAt: now.toISOString(), expiresAt: exp.toISOString() };
  const message = siwsMessage(fields);
  // Fallback for wallets without message signing: a transaction that can never be submitted (sequence 0 account).
  const tx = new TransactionBuilder(new Account(address, "-1"), { fee: "100", networkPassphrase: PASSPHRASE, timebounds: { minTime: 0, maxTime: Math.floor(exp.getTime() / 1000) } })
    .addOperation(Operation.manageData({ name: AUTH_DATA, value: nonce, source: address }))
    .addOperation(Operation.manageData({ name: "web_auth_domain", value: u.host.slice(0, 64), source: address }))
    .build();
  return { message, fields, challengeXdr: tx.toXDR() };
}

function decodeSig(s: string): Buffer | null {
  const t = s.trim();
  const b = /^[0-9a-f]{128}$/i.test(t) ? Buffer.from(t, "hex") : Buffer.from(t, "base64");
  return b.length === 64 ? b : null;
}

/** SEP-53 (Freighter and others): ed25519 over SHA-256("Stellar Signed Message:\n" + message); some wallets sign the raw message. */
function messageSigOk(address: string, message: string, sig: Buffer) {
  try {
    const kp = Keypair.fromPublicKey(address);
    const sep53 = createHash("sha256").update(Buffer.concat([Buffer.from("Stellar Signed Message:\n"), Buffer.from(message, "utf8")])).digest();
    return kp.verify(sep53, sig) || kp.verify(Buffer.from(message, "utf8"), sig);
  } catch {
    return false;
  }
}

function checkNonce(address: string, nonce: string, expiresAt: string) {
  if (Date.parse(expiresAt) < Date.now()) throw new Error("The sign-in message expired. Try again.");
  const r = nonce.slice(0, 16), m = nonce.slice(16);
  // Wallets may re-format the expiry; compare the instant, then check the nonce MAC against our own ISO form.
  const expIso = new Date(expiresAt).toISOString();
  if (!/^[0-9a-f]{32}$/.test(nonce) || !same(m, hmacHex(`${r}|${address}|${expIso}`))) throw new Error("Unknown sign-in nonce.");
}

function cookieFor(address: string, origin: string) {
  const exp = Date.now() + SESSION_HOURS * 3600_000;
  const value = `${address}.${exp}.${mac(`${address}|${exp}`)}`;
  const secure = new URL(origin).protocol === "https:" ? "; Secure" : "";
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_HOURS * 3600}${secure}`;
}

/** Checks a signed message and returns the session cookie for it. */
export function signIn(message: string, signature: string, origin: string) {
  const f = parseSiws(message);
  if (!f || !validAddress(f.address)) throw new Error("This is not a WhiteDon sign-in message.");
  const u = new URL(origin);
  if (f.domain !== u.host || f.uri !== u.origin) throw new Error("This sign-in message was made for another site.");
  checkNonce(f.address, f.nonce, f.expiresAt);
  const sig = decodeSig(signature);
  if (!sig || !messageSigOk(f.address, message, sig)) throw new Error("The signature does not match this wallet.");
  return { address: f.address, cookie: cookieFor(f.address, origin) };
}

/** Fallback: checks a signed challenge transaction (never submitted) and returns the session cookie. */
export function signInWithTx(signedXdr: string, origin: string) {
  let tx: Transaction;
  try {
    tx = TransactionBuilder.fromXDR(signedXdr, PASSPHRASE) as Transaction;
  } catch {
    throw new Error("Could not read the signed challenge.");
  }
  const op = tx.operations[0];
  const dom = tx.operations[1];
  if (tx.operations.length !== 2 || op.type !== "manageData" || op.name !== AUTH_DATA || dom.type !== "manageData" || dom.name !== "web_auth_domain") throw new Error("This is not a WhiteDon sign-in challenge.");
  const address = op.source ?? tx.source;
  if (!validAddress(address) || tx.source !== address || tx.sequence !== "0") throw new Error("This is not a WhiteDon sign-in challenge.");
  if (Buffer.from(dom.value ?? []).toString("utf8") !== new URL(origin).host.slice(0, 64)) throw new Error("This sign-in challenge was made for another site.");
  const nonce = Buffer.from(op.value ?? []).toString("utf8");
  const maxTime = Number(tx.timeBounds?.maxTime ?? 0) * 1000;
  checkNonce(address, nonce, new Date(maxTime).toISOString());
  const kp = Keypair.fromPublicKey(address);
  const ok = (tx.signatures as unknown as { signature: unknown }[]).some((s) => { try { return kp.verify(tx.hash(), Buffer.from(((s.signature as { value?: Uint8Array })?.value ?? s.signature) as Uint8Array)); } catch { return false; } });
  if (!ok) throw new Error("The signature does not match this wallet.");
  return { address, cookie: cookieFor(address, origin) };
}

export const signOutCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

/** The signed-in wallet of this request, or null. */
export function sessionAddress(req: Request): string | null {
  const raw = (req.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="));
  if (!raw) return null;
  const [address, exp, m] = raw.slice(COOKIE.length + 1).split(".");
  if (!address || !exp || !m || Number(exp) < Date.now()) return null;
  return same(m, mac(`${address}|${exp}`)) ? address : null;
}

/** What this wallet may do: the escrow roles of WhiteDon's campaigns and the verified-organisation record. */
export async function rolesOf(address: string | null): Promise<Roles> {
  if (!address) return NO_ROLES;
  const orgs = await listOrgs().catch(() => ({}));
  const myOrgs = new Set(Object.values(orgs).filter((o) => o.status === "verified" && o.wallet === address).map((o) => o.name));
  const charity = CAMPAIGNS.filter((c) => address === ROLES.serviceProvider || myOrgs.has(c.org)).map((c) => c.id);
  const signer = (["approver", "releaseSigner", "disputeResolver"] as const).filter((k) => ROLES[k] === address);
  const supplier = SUPPLIERS.map((s, i) => (s.key === address ? i : -1)).filter((i) => i >= 0);
  return { charity, signer, supplier, desk: address === VERIFIER };
}

export type Need = { kind: "charity"; campaign?: number } | { kind: "signer" } | { kind: "supplier"; index?: number } | { kind: "desk" };
/** Null when the signed-in wallet holds the role; otherwise a 401/403 response to return. */
export async function requireRole(req: Request, need: Need): Promise<Response | null> {
  const address = sessionAddress(req);
  if (!address) return Response.json({ error: "Sign in with Stellar, using the wallet that holds this role, first.", auth: "signin" }, { status: 401 });
  const r = await rolesOf(address);
  const ok =
    need.kind === "desk" ? r.desk
    : need.kind === "signer" ? r.signer.length > 0
    : need.kind === "supplier" ? (need.index == null ? r.supplier.length > 0 : r.supplier.includes(need.index))
    : need.campaign == null ? r.charity.length > 0 : r.charity.includes(need.campaign);
  if (ok) return null;
  const what = need.kind === "desk" ? "the verification desk" : need.kind === "signer" ? "an escrow signer" : need.kind === "supplier" ? "this order's supplier" : "the charity that runs this campaign";
  return Response.json({ error: `The signed-in wallet is not ${what}. Connect the authorised wallet, or try the roles in the sandbox.`, auth: "role" }, { status: 403 });
}

export const signerLabel = (k: string) => SIGNER_LABEL[k] ?? k;

/** Checks a wallet consent (see lib/consent.ts) for this address and action. Throws with a plain reason. */
export function verifyConsent(address: string, action: string, c: unknown) {
  const x = (c ?? {}) as { message?: unknown; signature?: unknown; signedXdr?: unknown };
  const message = typeof x.message === "string" ? x.message : "";
  if (!message) throw new Error("Please confirm this in your wallet first.");
  const lines = message.split("\n");
  const when = Date.parse((lines.find((l) => l.startsWith("Time: ")) ?? "").slice(6));
  if (lines[0] !== `WhiteDon: ${action}` || !lines.includes(`Wallet: ${address}`) || !(Math.abs(Date.now() - when) < CONSENT_MINUTES * 60_000))
    throw new Error("The wallet confirmation does not match this request. Try again.");
  if (typeof x.signature === "string") {
    const sig = decodeSig(x.signature);
    if (sig && messageSigOk(address, message, sig)) return;
  }
  if (typeof x.signedXdr === "string") {
    try {
      const tx = TransactionBuilder.fromXDR(x.signedXdr, PASSPHRASE) as Transaction;
      const op = tx.operations[0];
      const digest = createHash("sha256").update(message, "utf8").digest("hex").slice(0, 64);
      if (tx.source === address && op?.type === "manageData" && op.name === CONSENT_DATA && Buffer.from(op.value ?? []).toString("utf8") === digest) {
        const kp = Keypair.fromPublicKey(address);
        const ok = (tx.signatures as unknown as { signature: unknown }[]).some((s) => { try { return kp.verify(tx.hash(), Buffer.from(((s.signature as { value?: Uint8Array })?.value ?? s.signature) as Uint8Array)); } catch { return false; } });
        if (ok) return;
      }
    } catch {}
  }
  throw new Error("The wallet signature does not match this wallet.");
}

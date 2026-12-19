// Sign in with Stellar, offline check: a SEP-53 message signature, a raw one, the fallback
// challenge transaction, and the refusals (other wallet, other site, tampered nonce).
// Run: npx tsx --conditions=react-server scripts/siws-check.mts
import { createHash } from "node:crypto";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { challenge, signIn, signInWithTx, rolesOf } from "../lib/auth";
import { PASSPHRASE } from "../lib/stellar";
import { ROLES } from "../lib/milestones";

const origin = "http://localhost:3500";
let pass = 0, fail = 0;
const ok = (name: string, f: () => unknown, expectError = false) => {
  try {
    f();
    if (expectError) { fail++; console.log("FAIL (no error)", name); } else { pass++; console.log("ok  ", name); }
  } catch (e) {
    if (expectError) { pass++; console.log("ok  ", name, "→", (e as Error).message); } else { fail++; console.log("FAIL", name, (e as Error).message); }
  }
};
const kp = Keypair.random();
const sep53 = (m: string) => createHash("sha256").update("Stellar Signed Message:\n" + m).digest();
const c = challenge(kp.publicKey(), origin);
ok("SEP-53 signature", () => signIn(c.message, Buffer.from(kp.sign(sep53(c.message))).toString("base64"), origin));
ok("raw message signature (hex)", () => signIn(c.message, Buffer.from(kp.sign(Buffer.from(c.message))).toString("hex"), origin));
ok("another wallet's signature is refused", () => signIn(c.message, Buffer.from(Keypair.random().sign(sep53(c.message))).toString("base64"), origin), true);
ok("another site is refused", () => signIn(c.message, Buffer.from(kp.sign(sep53(c.message))).toString("base64"), "https://evil.example"), true);
const tampered = c.message.replace(/Nonce: (\w)/, (_, x) => "Nonce: " + (x === "a" ? "b" : "a"));
ok("tampered nonce is refused", () => signIn(tampered, Buffer.from(kp.sign(sep53(tampered))).toString("base64"), origin), true);
const tx = TransactionBuilder.fromXDR(c.challengeXdr, PASSPHRASE);
tx.sign(kp);
ok("challenge transaction fallback", () => signInWithTx(tx.toXDR(), origin));
const tx2 = TransactionBuilder.fromXDR(c.challengeXdr, PASSPHRASE);
tx2.sign(Keypair.random());
ok("challenge signed by another key is refused", () => signInWithTx(tx2.toXDR(), origin), true);
const r = await rolesOf(ROLES.serviceProvider);
ok("charity account gets the charity role", () => { if (!r.charity.length) throw new Error("no charity role"); });
const r2 = await rolesOf(ROLES.releaseSigner);
ok("release signer gets the signer role", () => { if (!r2.signer.includes("releaseSigner")) throw new Error(JSON.stringify(r2)); });
const r3 = await rolesOf(kp.publicKey());
ok("a random wallet has no role", () => { if (r3.charity.length || r3.signer.length || r3.supplier.length || r3.desk) throw new Error(JSON.stringify(r3)); });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

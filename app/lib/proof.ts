// Wallet-signed proofs: a no-op Stellar transaction from a given account whose memo is the sha256
// of a record (an invoice file, a delivery photo, a parcel receipt, an organization application or
// its approval). The server only builds it; the account holder signs in their own wallet; the
// server checks the signer and the hash, then submits.
import "server-only";
import { Memo, Operation, TransactionBuilder, type Transaction } from "@stellar/stellar-sdk";
import { ROLES } from "./milestones";
import { PASSPHRASE } from "./stellar";
import { horizon } from "./stellarServer";

export const CHARITY = ROLES.serviceProvider;

export function assertCharity(signer: unknown) {
  if (signer !== CHARITY) throw new Error("Only the charity's wallet (the escrow service provider) can sign this record.");
}

/** Unsigned tx from `account` carrying the hash as its memo. */
export async function proofXdrFrom(account: string, sha256hex: string) {
  const acct = await horizon().loadAccount(account);
  return new TransactionBuilder(acct, { fee: "1000", networkPassphrase: PASSPHRASE })
    .addOperation(Operation.bumpSequence({ bumpTo: acct.sequenceNumber() })) // no-op: the memo is the record
    .addMemo(Memo.hash(sha256hex))
    .setTimeout(300)
    .build()
    .toXDR();
}

/** Checks the signed tx comes from `account` and carries exactly this hash, then submits it. Returns the tx hash. */
export async function submitProofFrom(account: string, signedXdr: unknown, sha256hex: string) {
  if (typeof signedXdr !== "string" || signedXdr.length < 50) throw new Error("No signed transaction.");
  let tx: Transaction;
  try {
    tx = TransactionBuilder.fromXDR(signedXdr, PASSPHRASE) as Transaction;
  } catch {
    throw new Error("Could not read the transaction.");
  }
  if (tx.source !== account) throw new Error("The transaction is not from the expected account.");
  if (tx.operations.length !== 1 || tx.operations[0].type !== "bumpSequence") throw new Error("Unexpected transaction.");
  const memo = tx.memo.type === "hash" && tx.memo.value ? Buffer.from(tx.memo.value as Buffer).toString("hex") : "";
  if (memo !== sha256hex) throw new Error("The signed record does not match.");
  try {
    const r = await horizon().submitTransaction(tx);
    return r.hash;
  } catch {
    throw new Error("Stellar rejected the transaction: it needs the account holder's own signature.");
  }
}

/** The charity's own proofs (evidence anchors, parcel receipts). */
export async function proofXdr(signer: unknown, sha256hex: string) {
  assertCharity(signer);
  return proofXdrFrom(CHARITY, sha256hex);
}
export const submitProof = (signedXdr: unknown, sha256hex: string) => submitProofFrom(CHARITY, signedXdr, sha256hex);

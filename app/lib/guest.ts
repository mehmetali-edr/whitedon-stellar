// Wallet-free giving. Each browser gets a quiet donor account that the server
// holds for it, so a donor never sees a wallet, seed phrase or network fee.
// The receipts are still real program accounts anyone can verify.
// Devnet demo only: the secret keys sit in .data/guests.json (gitignored).
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { Keypair, LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { MINT, badgePda, campaignPda, donationPda, toUnits, vaultPda } from "./chain";
import { conn, keys, programAs, sendTx } from "./server";

const DATA_DIR = process.env.VERCEL ? "/tmp/whitedon-data" : path.resolve(process.cwd(), ".data");
const FILE = path.join(DATA_DIR, "guests.json");
const ID = /^[a-z0-9-]{16,64}$/i;

type Store = Record<string, number[]>;
function read(): Store {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return {};
  }
}

export function validGuestId(id: unknown): id is string {
  return typeof id === "string" && ID.test(id);
}

export function guestKey(id: string): Keypair {
  const store = read();
  if (store[id]) return Keypair.fromSecretKey(Uint8Array.from(store[id]));
  const kp = Keypair.generate();
  store[id] = Array.from(kp.secretKey);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(store));
  return kp;
}

export type Gift = { campaignId: number; amount: number };
export const MAX_GIFT = 5000;

/**
 * One transaction: the org tops the donor account up with exactly the gift in
 * test dollars plus rent for the receipts, then the donor account donates.
 * The org pays the network fee.
 */
export async function giveAsGuest(id: string, gifts: Gift[], kind: number) {
  const donor = guestKey(id);
  const org = keys.org;
  const merged = new Map<number, number>();
  for (const g of gifts) {
    const amount = Math.round(Number(g.amount) * 100) / 100;
    if (Number.isInteger(g.campaignId) && amount > 0) merged.set(g.campaignId, (merged.get(g.campaignId) ?? 0) + amount);
  }
  if (!merged.size) throw new Error("Choose at least one amount");
  const total = [...merged.values()].reduce((a, b) => a + b, 0);
  if (total > MAX_GIFT) throw new Error(`The demo accepts up to $${MAX_GIFT} per gift.`);

  const program = programAs(donor);
  const donorToken = getAssociatedTokenAddressSync(MINT, donor.publicKey);
  const tx = new Transaction()
    .add(createAssociatedTokenAccountIdempotentInstruction(org.publicKey, donorToken, donor.publicKey, MINT))
    .add(createMintToInstruction(MINT, donorToken, org.publicKey, toUnits(total).toNumber()));

  // Each receipt account needs rent; the donor account pays it.
  const need = 0.0025 * LAMPORTS_PER_SOL * merged.size;
  const have = await conn.getBalance(donor.publicKey);
  if (have < need) tx.add(SystemProgram.transfer({ fromPubkey: org.publicKey, toPubkey: donor.publicKey, lamports: Math.ceil(need - have) }));

  const ids = [...merged.keys()];
  const campaigns = ids.map(campaignPda);
  const states = await program.account.campaign.fetchMultiple(campaigns);
  for (let i = 0; i < ids.length; i++) {
    if (!states[i]) throw new Error(`Campaign #${ids[i]} not found`);
    tx.add(
      await program.methods
        .donate(toUnits(merged.get(ids[i])!), kind)
        .accounts({
          donor: donor.publicKey,
          campaign: campaigns[i],
          mint: MINT,
          vault: vaultPda(campaigns[i]),
          donorToken,
          donation: donationPda(campaigns[i], states[i].donationCount.toNumber()),
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .instruction()
    );
  }
  const sig = await sendTx(tx, [org, donor]);
  return { sig, donor: donor.publicKey.toBase58(), total };
}

export async function claimBadgeAsGuest(id: string, category: number, campaignId: number, receipt: string) {
  const donor = guestKey(id);
  const org = keys.org;
  const tx = new Transaction();
  const need = 0.002 * LAMPORTS_PER_SOL;
  const have = await conn.getBalance(donor.publicKey);
  if (have < need) tx.add(SystemProgram.transfer({ fromPubkey: org.publicKey, toPubkey: donor.publicKey, lamports: Math.ceil(need - have) }));
  tx.add(
    await programAs(donor)
      .methods.claimBadge(category)
      .accounts({
        donor: donor.publicKey,
        campaign: campaignPda(campaignId),
        donation: new PublicKey(receipt),
        badge: badgePda(donor.publicKey, category),
      })
      .instruction()
  );
  return sendTx(tx, [org, donor]);
}

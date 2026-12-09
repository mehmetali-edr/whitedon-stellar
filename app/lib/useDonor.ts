"use client";
// One way to give, wallet or not. Without a wallet the server gives through
// this browser's own donor account; with Phantom connected the donor signs.
import { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { confirmTx } from "./chain";
import { buildDonateTx, preflight, type Gift } from "./donate";
import { programError } from "./errors";
import { refreshChain } from "./useChain";

const KEY = "whitedon-guest";

export function guestId() {
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
  }
  return id;
}

let cachedDonor: string | null = null;

export function useDonor() {
  const { connection } = useConnection();
  const { publicKey, sendTransaction } = useWallet();
  const [guest, setGuest] = useState<string | null>(cachedDonor);

  useEffect(() => {
    if (cachedDonor) return;
    fetch("/api/give?guest=" + guestId())
      .then((r) => r.json())
      .then((j) => {
        if (j.donor) {
          cachedDonor = j.donor;
          setGuest(j.donor);
        }
      })
      .catch(() => {});
  }, []);

  /** The account whose receipts are "mine": the wallet if connected, else the quiet donor account. */
  const donor = publicKey?.toBase58() ?? guest;
  /** Every donor account this browser has used, so nothing disappears when the wallet disconnects. */
  const mine = [guest, publicKey?.toBase58()].filter(Boolean) as string[];

  async function give(gifts: Gift[], kind = 0): Promise<string> {
    const total = gifts.reduce((s, g) => s + g.amount, 0);
    try {
      if (publicKey) {
        const tx = await buildDonateTx(connection, publicKey, gifts, kind);
        const problem = await preflight(connection, tx, publicKey, total);
        if (problem) throw new Error(problem.reason);
        const sig = await sendTransaction(tx, connection);
        await confirmTx(connection, sig);
        refreshChain();
        return sig;
      }
      const r = await fetch("/api/give", { method: "POST", body: JSON.stringify({ guest: guestId(), gifts, kind }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      refreshChain();
      return j.sig;
    } catch (e) {
      throw new Error(trError(programError(e)));
    }
  }

  async function claimBadge(category: number, campaignId: number, receipt: string): Promise<string> {
    const r = await fetch("/api/give", { method: "POST", body: JSON.stringify({ guest: guestId(), badge: { category, campaignId, receipt } }) });
    const j = await r.json();
    if (!r.ok) throw new Error(trError(j.error));
    refreshChain();
    return j.sig;
  }

  return { donor, mine, wallet: publicKey?.toBase58() ?? null, give, claimBadge };
}

/** Plain Turkish for the errors a donor can actually meet. */
export function trError(s: string) {
  if (/cancelled the transaction/i.test(s)) return "Bağışı iptal ettin.";
  if (/needs a little devnet SOL/.test(s)) return "Cüzdanında işlem ücreti için bakiye yok.";
  const m = s.match(/You have \$([\d.,]+) in test dollars and this gift needs \$([\d.,]+)/);
  if (m) return `Cüzdanında $${m[1]} var, bu bağış $${m[2]} gerektiriyor.`;
  if (/Choose at least one amount/.test(s)) return "En az bir tutar seç.";
  if (/up to \$(\d+)/.test(s)) return `Demoda tek seferde en fazla $${s.match(/up to \$(\d+)/)![1]} bağışlanabilir.`;
  if (/wait a moment/.test(s)) return "Bir sonraki bağış için birkaç saniye bekle.";
  if (/slow to confirm/i.test(s)) return "Kayıt biraz gecikti. Birazdan Bağışlarım sayfasında görünecek.";
  if (/zakat/i.test(s)) return "Zekât sadece zekâta uygun kampanyalara verilebilir.";
  return s;
}

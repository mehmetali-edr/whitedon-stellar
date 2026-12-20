// Forwards a wallet-signed Trustless Work transaction and records it in our action log.
import { NextResponse } from "next/server";
import { TransactionBuilder } from "@stellar/stellar-sdk";
import { PASSPHRASE } from "@/lib/stellar";
import { addLog, escrowIds, invalidateEscrow, send, twError } from "@/lib/tw";
import { update } from "@/lib/store";

type LogIn = { action?: string; contractId?: string; actor?: string; amount?: number; index?: number; reason?: string };

export async function POST(req: Request) {
  const { signedXdr, closeCampaign, log } = (await req.json().catch(() => ({}))) as { signedXdr?: string; closeCampaign?: number; log?: LogIn };
  if (typeof signedXdr !== "string" || signedXdr.length < 50) return NextResponse.json({ error: "No signed transaction" }, { status: 400 });
  let txHash = "";
  let source = "";
  try {
    const tx = TransactionBuilder.fromXDR(signedXdr, PASSPHRASE);
    txHash = Buffer.from(tx.hash()).toString("hex");
    source = "source" in tx ? tx.source : "";
  } catch {
    return NextResponse.json({ error: "Could not read the transaction" }, { status: 400 });
  }
  try {
    const r = await send(signedXdr);
    if (log?.action && log.contractId) {
      const ids = await escrowIds();
      const campaign = Number(Object.entries(ids).find(([, v]) => v === log.contractId)?.[0] ?? 0);
      await addLog({
        campaign,
        contractId: log.contractId,
        action: log.action,
        actor: source || log.actor || "",
        tx: txHash,
        at: Math.floor(Date.now() / 1000),
        amount: typeof log.amount === "number" ? log.amount : undefined,
        index: typeof log.index === "number" ? log.index : undefined,
        reason: typeof log.reason === "string" ? log.reason.slice(0, 300) : undefined,
      });
      invalidateEscrow(log.contractId);
    }
    if (Number.isInteger(closeCampaign)) await update<Record<string, number>>("closed", {}, (m) => void (m[String(closeCampaign)] = Math.floor(Date.now() / 1000)));
    return NextResponse.json({ ...r, txHash });
  } catch (e) {
    return NextResponse.json({ error: twError(e) }, { status: 400 });
  }
}

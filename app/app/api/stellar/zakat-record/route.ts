// After a pay_zakat transaction lands, the browser posts its hash here. We read the zakat
// contract's own SplitPaid events for that transaction from Soroban RPC (nothing is taken on
// trust from the client) and record the parts that went into campaign escrows, so they show up
// as deposits in the campaign pages and the public ledger.
import { NextResponse } from "next/server";
import { scValToNative } from "@stellar/stellar-sdk";
import { ZAKAT_ID, fromUnits, server } from "@/lib/stellar";
import { addLog, escrowIds, invalidateEscrow, readLog } from "@/lib/tw";

export async function POST(req: Request) {
  const { hash } = (await req.json().catch(() => ({}))) as { hash?: string };
  if (typeof hash !== "string" || !/^[0-9a-f]{64}$/i.test(hash)) return NextResponse.json({ error: "Invalid transaction" }, { status: 400 });
  const rpc = server();
  const tx = await rpc.getTransaction(hash);
  if (tx.status !== "SUCCESS") return NextResponse.json({ error: "Transaction not found or failed" }, { status: 400 });
  const ev = await rpc.getEvents({ startLedger: tx.ledger, endLedger: tx.ledger + 1, filters: [{ type: "contract", contractIds: [ZAKAT_ID] }], limit: 100 });
  const ids = await escrowIds();
  const byEscrow = new Map(Object.entries(ids).map(([k, v]) => [v, Number(k)]));
  const seen = new Set((await readLog()).map((l) => l.tx + l.contractId));
  const recorded: { campaign: number; amount: number; kind: string }[] = [];
  for (const e of ev.events) {
    if (e.txHash !== hash) continue;
    const topics = e.topic.map((t) => scValToNative(t));
    // topics: ["zakat", "split", user, to]
    if (topics[0] !== "zakat" || topics[1] !== "split") continue;
    const [, , user, to] = topics as [string, string, string, string];
    const v = scValToNative(e.value) as { amount: bigint; kind: number };
    const campaign = byEscrow.get(to);
    if (!campaign || seen.has(hash + to)) continue;
    const amount = fromUnits(v.amount);
    const kind = Number(v.kind) === 0 ? "zakat" : "sadaqah";
    await addLog({ campaign, contractId: to, action: "fund", actor: user, tx: hash, at: Math.floor(Date.now() / 1000), amount, reason: kind });
    invalidateEscrow(to);
    recorded.push({ campaign, amount, kind });
  }
  return NextResponse.json({ recorded });
}

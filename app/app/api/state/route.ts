import { getState } from "@/lib/server";
import { displayDescription, ruleAudit, ruleVerdict } from "@/lib/auditor";
import { readInvoiceMeta } from "@/lib/invoiceMeta";
import { looksTurkish } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const state = await getState();
    const metas = readInvoiceMeta();
    // The score and hold are on chain. The Auditor's report (checks, verdict)
    // is kept off chain; when it is missing or from before the Turkish
    // version, rebuild it from the deterministic rules (score, hold and proof
    // tx stay as recorded).
    const invoices = state.invoices.map((inv) => {
      const shown = { ...inv, description: displayDescription(inv.description), ...(metas[inv.pda] ? { meta: metas[inv.pda] } : {}) };
      if (!inv.audited || (inv.note?.checks && looksTurkish(inv.note.verdict))) return shown;
      const c = state.campaigns.find((x) => x.id === inv.campaign);
      if (!c) return shown;
      const r = ruleAudit(inv, c, state);
      const keepVerdict = inv.note && looksTurkish(inv.note.verdict);
      return {
        ...shown,
        note: {
          score: inv.aiScore,
          hold: inv.aiHeld,
          verdict: keepVerdict ? inv.note!.verdict : ruleVerdict({ ...r, hold: inv.aiHeld }),
          reasons: keepVerdict ? inv.note!.reasons : r.reasons,
          checks: r.checks,
          mode: keepVerdict ? inv.note!.mode : ("rules" as const),
          at: inv.note?.at ?? inv.time * 1000,
          tx: inv.note?.tx,
        },
      };
    });
    return Response.json({ ...state, invoices });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 503 });
  }
}

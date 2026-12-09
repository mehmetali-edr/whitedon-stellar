"use client";
// The AI Auditor's report for one invoice: the decision, the score and every
// check it ran, each with the reason in plain Turkish.
import type { AuditNote, InvoiceView } from "@/lib/chain";
import { TxLink } from "./Bits";

const ICON = { ok: "✓", warn: "!", fail: "✕", na: "–" } as const;

export function decisionOf(inv: InvoiceView) {
  if (!inv.audited) return { cls: "wait", text: "Denetim bekliyor" };
  if (inv.aiHeld) return { cls: "hold", text: "Durduruldu: tüm yetkililerin onayı gerekli" };
  if ((inv.note?.checks ?? []).some((k) => k.status === "warn" || k.status === "fail")) return { cls: "warn", text: "Makul, dikkat notlarıyla" };
  return { cls: "fair", text: "Temiz: normal onay kuralı" };
}

export default function AuditReport({ inv, note, compact = false }: { inv: InvoiceView; note?: AuditNote; compact?: boolean }) {
  const n = note ?? inv.note;
  if (!inv.audited || !n) return <div className="audit-report wait">Yapay zekâ denetçisi bu faturayı henüz incelemedi. İncelenmeden ödenemez.</div>;
  const d = decisionOf(inv);
  const checks = n.checks ?? [];
  const counts = { ok: 0, warn: 0, fail: 0, na: 0 };
  checks.forEach((k) => counts[k.status]++);
  return (
    <div className={`audit-report ${d.cls}`}>
      <div className="ar-head">
        <div className="ar-gauge" style={{ ["--p" as string]: `${inv.aiScore}%` }} aria-label={`Risk ${inv.aiScore}/100`}>
          <b>{inv.aiScore}</b><small>risk</small>
        </div>
        <div style={{ minWidth: 0 }}>
          <div className="ar-decision">{d.text}</div>
          <div className="ar-verdict">{n.verdict}</div>
          {checks.length > 0 && (
            <div className="ar-counts">
              <span className="ok">{counts.ok} temiz</span>
              {counts.warn > 0 && <span className="warn">{counts.warn} dikkat</span>}
              {counts.fail > 0 && <span className="fail">{counts.fail} sorun</span>}
            </div>
          )}
        </div>
      </div>
      {checks.length > 0 && (
        <ul className={`ar-checks ${compact ? "compact" : ""}`}>
          {checks.filter((k) => !compact || k.status !== "na").map((k) => (
            <li key={k.id} className={k.status}>
              <i aria-hidden>{ICON[k.status]}</i>
              <div>
                <b>{k.label}</b>
                {k.points > 0 && <span className="ar-pts">+{k.points} risk</span>}
                <div>{k.detail}</div>
              </div>
            </li>
          ))}
        </ul>
      )}
      {checks.length === 0 && n.reasons.length > 0 && <ul className="ar-checks">{n.reasons.map((r, i) => <li key={i} className="warn"><i>!</i><div>{r}</div></li>)}</ul>}
      {n.tx && <div className="ar-foot">Karar kayda geçti · <TxLink sig={n.tx} label="Kararı doğrula" /></div>}
    </div>
  );
}

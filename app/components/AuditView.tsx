// The auditor's result for one invoice: which auditor ran (AI + rules, or rules only), the verdict,
// every flag with its reason, and what the AI read from the PDF. It only informs; people decide.
import type { Evidence } from "@/lib/evidence";

type Audit = NonNullable<Evidence["audit"]>;
const icon = (s: string) => (s === "ok" ? "✅" : s === "warn" ? "⚠️" : s === "fail" ? "⛔" : "•");

export function AuditMode({ a }: { a: Audit }) {
  const ai = a.mode === "ai";
  const why = a.aiStatus === "busy" ? " (AI was busy, rules only)" : a.aiStatus === "off" ? "" : "";
  return (
    <span className={`chip ${ai ? "ok" : ""}`} title={ai ? `Read by ${a.ai?.model}` : "The AI reader did not run for this invoice"}>
      {ai ? "AI + rules" : "Rules"}{why}
    </span>
  );
}

export function AuditBody({ a }: { a: Audit }) {
  return (
    <div className="grid" style={{ gap: 6 }}>
      <div className="note">{a.verdict}</div>
      {a.flags.map((f) => (
        <div key={f.id} className="row note" style={{ gap: 8, alignItems: "start" }}>
          <span>{icon(f.status)}</span>
          <span><b style={{ color: "var(--text)" }}>{f.label}:</b> {f.detail}</span>
        </div>
      ))}
      {a.ai && (
        <div className="note" style={{ fontSize: 12, padding: "8px 10px", borderRadius: 10, background: "var(--surface-2)" }}>
          <b style={{ color: "var(--text)" }}>What the AI read on the PDF:</b> {a.ai.read.supplier || "?"} · tax no. {a.ai.read.taxNumber || "?"} · invoice {a.ai.read.invoiceNo || "?"} · {a.ai.read.date || "?"} · total {a.ai.read.total ? "$" + a.ai.read.total.toLocaleString("en-US") : "?"}
          {a.ai.read.items ? ` · ${a.ai.read.items}` : ""} <span className="mono">({a.ai.model})</span>
        </div>
      )}
      <div className="note" style={{ fontSize: 12 }}>
        {a.mode === "ai" ? "An AI read the invoice on top of the fixed rules. " : "This invoice was checked by the fixed rules. "}
        The auditor only flags with reasons. It cannot stop or approve money; people decide.
      </div>
    </div>
  );
}

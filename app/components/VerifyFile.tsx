"use client";
// Anyone can check a file against the record: the hash is computed in this browser (the file is
// never uploaded), then looked up among the evidence and compared with the memo of its Stellar transaction.
import { useState } from "react";
import { expert } from "@/lib/stellar";

export async function sha256File(f: Blob) {
  const d = await crypto.subtle.digest("SHA-256", await f.arrayBuffer());
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Result = {
  sha256: string;
  found: boolean;
  evidence?: { kind: string; name: string; campaign: number; campaignTitle: string; milestone: number; withdrawn: boolean; at: number };
  tx?: string | null;
  onChain?: { memoMatches: boolean; source: string; ledgerAt: string } | null;
};

export default function VerifyFile() {
  const [r, setR] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const check = async (f?: File | null) => {
    if (!f) return;
    setBusy(true);
    setErr("");
    setR(null);
    try {
      const sha = await sha256File(f);
      const j = await fetch("/api/evidence/verify?sha256=" + sha).then((x) => x.json());
      if (j.error) throw new Error(j.error);
      setR(j);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const ok = r?.found && r.onChain?.memoMatches;
  return (
    <section className="card pad grid" style={{ gap: 10 }}>
      <h2 style={{ fontSize: 19 }}>Verify a file</h2>
      <div className="note">
        Have an invoice or a delivery photo? Choose it here. Its SHA-256 is computed in your browser (the file is not uploaded) and
        compared with the hash the charity signed onto Stellar.
      </div>
      <label
        className="card pad"
        style={{ boxShadow: "none", border: "1px dashed var(--line, #d9cbb8)", textAlign: "center", cursor: "pointer" }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          check(e.dataTransfer.files?.[0]);
        }}
      >
        <input type="file" style={{ display: "none" }} onChange={(e) => check(e.target.files?.[0])} />
        {busy ? "Checking…" : "Drop a file here or click to choose"}
      </label>
      {err && <div className="note" style={{ color: "var(--bad, #b42318)" }}>{err}</div>}
      {r && (
        <div className="grid" style={{ gap: 6 }}>
          <div className="mono note" style={{ wordBreak: "break-all", fontSize: 11 }}>sha256 {r.sha256}</div>
          {ok ? (
            <>
              <span className="chip ok" style={{ justifySelf: "start" }}>Match: this is the exact file on record</span>
              <div className="note">
                {r.evidence!.kind === "invoice" ? "Invoice" : "Delivery photo"} “{r.evidence!.name}” · {r.evidence!.campaignTitle}, delivery {r.evidence!.milestone + 1}
                {r.evidence!.withdrawn ? " · later withdrawn by the charity" : ""}. Signed on Stellar by {r.onChain!.source.slice(0, 6)}…{r.onChain!.source.slice(-4)} on {r.onChain!.ledgerAt.slice(0, 10)}.
              </div>
              {r.tx && <a className="x note" href={expert("tx", r.tx)} target="_blank" rel="noreferrer">See the transaction and its memo ✓</a>}
            </>
          ) : r.found ? (
            <span className="chip warn" style={{ justifySelf: "start" }}>On record, but its Stellar anchor could not be confirmed</span>
          ) : (
            <span className="chip bad" style={{ justifySelf: "start" }}>No match: this file is not on record (even one changed byte gives a different hash)</span>
          )}
        </div>
      )}
    </section>
  );
}

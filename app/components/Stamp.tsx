"use client";
// The moment of decision, made visible: a rubber-stamp overlay after a veto
// or a payout. Purely visual; the transaction already happened.
import { useEffect, useState } from "react";
import { TxLink } from "./Bits";

export type StampData = { kind: "veto" | "paid" | "approved"; amount: string; line: string; sig?: string } | null;

export default function Stamp({ data, onDone }: { data: StampData; onDone: () => void }) {
  useEffect(() => {
    if (!data) return;
    const id = setTimeout(onDone, 4200);
    return () => clearTimeout(id);
  }, [data, onDone]);
  if (!data) return null;
  const word = data.kind === "veto" ? "DISPUTED" : data.kind === "paid" ? "PAID" : "APPROVED";
  const sub =
    data.kind === "veto"
      ? `${data.amount} stays in escrow for the resolver`
      : data.kind === "paid"
        ? `${data.amount} sent to the supplier`
        : "Signature recorded on Stellar";
  return (
    <div className={`stamp-overlay ${data.kind}`} onClick={onDone} role="status">
      <div className="stamp-card">
        <div className="stamp" translate="no">{word}</div>
        <div className="stamp-sub">{sub}</div>
        <div className="stamp-line">{data.line}</div>
        {data.sig && <div onClick={(e) => e.stopPropagation()}><TxLink sig={data.sig} label="Verify on Stellar" /></div>}
      </div>
    </div>
  );
}

/** Lets any action show the stamp: the Shell mounts one <StampHost />. */
export function showStamp(data: StampData) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("whitedon-stamp", { detail: data }));
}
export function StampHost() {
  const [data, setData] = useState<StampData>(null);
  useEffect(() => {
    const f = (e: Event) => setData((e as CustomEvent<StampData>).detail);
    window.addEventListener("whitedon-stamp", f);
    return () => window.removeEventListener("whitedon-stamp", f);
  }, []);
  return <Stamp data={data} onDone={() => setData(null)} />;
}

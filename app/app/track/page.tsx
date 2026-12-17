"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import VerifyFile from "@/components/VerifyFile";

export default function TrackSearch() {
  const [tx, setTx] = useState("");
  const router = useRouter();
  const ok = /^[0-9a-f]{64}$/i.test(tx.trim());
  return (
    <div className="grid" style={{ gap: 18, maxWidth: 680 }}>
    <div className="card pad grid" style={{ gap: 10 }}>
      <h1 style={{ fontSize: 26 }}>Track a donation</h1>
      <p className="note" style={{ margin: 0 }}>Paste the Stellar transaction hash of your donation or zakat payment. Your donations are also listed under My donations.</p>
      <input className="input mono" placeholder="64-character transaction hash" value={tx} onChange={(e) => setTx(e.target.value)} />
      <button className="btn" style={{ justifySelf: "start" }} disabled={!ok} onClick={() => router.push("/track/" + tx.trim().toLowerCase())}>Show the timeline</button>
    </div>
    <VerifyFile />
    </div>
  );
}

"use client";
// Role sandbox: try every escrow role without anyone's real keys. This browser makes five testnet
// keys (charity, approver, release signer, resolver, supplier) and keeps them in localStorage only.
// WhiteDon's server builds unsigned Trustless Work transactions for their public addresses; each step
// is signed here, by the key of the role that acts. A wrong role simply cannot sign.
import { useEffect, useState } from "react";
import { Asset, Horizon, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { HORIZON, PASSPHRASE, TXAU, USDC, expert } from "@/lib/stellar";

type Keys = { org: string; approver: string; releaseSigner: string; resolver: string; supplier: string };
type Step = { label: string; tx?: string };
type Box = { keys: Keys; contractId: string | null; stage: Stage; steps: Step[] };
type Stage = "new" | "funded" | "delivered" | "approved" | "released" | "disputed" | "resolved";
const KEY = "whitedon-role-sandbox";
export const SANDBOX_ROLES = ["approver", "releaseSigner", "resolver"] as const;
export type SandboxRole = (typeof SANDBOX_ROLES)[number] | "org";

const pub = (s: string) => Keypair.fromSecret(s).publicKey();
const short = (a: string) => a.slice(0, 4) + "…" + a.slice(-4);

async function post<T>(url: string, body: unknown): Promise<T> {
  const j = await fetch(url, { method: "POST", body: JSON.stringify(body) }).then((r) => r.json());
  if (j.error) throw new Error(j.error);
  return j as T;
}
const signWith = (xdr: string, secret: string) => {
  const t = TransactionBuilder.fromXDR(xdr, PASSPHRASE);
  t.sign(Keypair.fromSecret(secret));
  return t.toXDR();
};
async function twStep(box: Box, role: keyof Keys, action: Record<string, unknown>) {
  const signer = pub(box.keys[role]);
  const { unsignedXdr } = await post<{ unsignedXdr: string }>("/api/tw/build", { ...action, contractId: box.contractId, signer });
  const r = await post<{ txHash: string }>("/api/tw/send", { signedXdr: signWith(unsignedXdr, box.keys[role]) });
  return r.txHash;
}

export function useSandbox() {
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    try {
      setBox(JSON.parse(localStorage.getItem(KEY) ?? "null"));
    } catch {}
  }, []);
  const save = (b: Box | null) => {
    setBox(b);
    if (b) localStorage.setItem(KEY, JSON.stringify(b));
    else localStorage.removeItem(KEY);
  };
  return { box, save };
}

export default function RoleSandbox({ role, onRole }: { role: SandboxRole; onRole: (r: SandboxRole) => void }) {
  const { box, save } = useSandbox();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const run = async (label: string, f: () => Promise<Box>) => {
    setBusy(label);
    setErr("");
    try {
      save(await f());
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const create = () =>
    run("Creating your sandbox…", async () => {
      const keys: Keys = { org: "", approver: "", releaseSigner: "", resolver: "", supplier: "" };
      for (const k of Object.keys(keys) as (keyof Keys)[]) keys[k] = Keypair.random().secret();
      const b: Box = { keys, contractId: null, stage: "new", steps: [] };
      const p = Object.fromEntries(Object.entries(keys).map(([k, s]) => [k, pub(s)])) as Keys;
      // 1. five testnet accounts (friendbot)
      setBusy("1/4 Creating five testnet accounts…");
      await Promise.all(Object.values(p).map((a) => fetch("https://friendbot.stellar.org/?addr=" + a).then((r) => { if (!r.ok) throw new Error("Friendbot did not create an account. Try again in a minute."); })));
      // 2. the charity and the supplier can hold test USDC (the faucet also needs the TXAU line)
      setBusy("2/4 Adding test USDC trustlines…");
      const hz = new Horizon.Server(HORIZON);
      for (const [k, assets] of [["org", [new Asset(USDC.code, USDC.issuer), new Asset("TXAU", TXAU.issuer)]], ["supplier", [new Asset(USDC.code, USDC.issuer)]]] as const) {
        const acct = await hz.loadAccount(p[k]);
        const tb = new TransactionBuilder(acct, { fee: "10000", networkPassphrase: PASSPHRASE });
        for (const a of assets) tb.addOperation(Operation.changeTrust({ asset: a }));
        const tx = tb.setTimeout(120).build();
        tx.sign(Keypair.fromSecret(keys[k]));
        await hz.submitTransaction(tx);
      }
      // 3. test USDC for the charity, which also plays the donor here
      setBusy("3/4 Getting test USDC…");
      await post("/api/stellar/faucet", { address: p.org });
      // 4. deploy the escrow (signed by the sandbox charity) and fund $10
      setBusy("4/4 Deploying the escrow and funding $10…");
      const { unsignedXdr } = await post<{ unsignedXdr: string }>("/api/tw/sandbox", p);
      const d = await post<{ txHash: string; contractId?: string; escrow?: { contractId?: string } }>("/api/tw/send", { signedXdr: signWith(unsignedXdr, keys.org) });
      b.contractId = d.contractId ?? d.escrow?.contractId ?? null;
      if (!b.contractId) throw new Error("The escrow was deployed but its address did not come back. Try again.");
      b.steps.push({ label: "Escrow deployed by the charity", tx: d.txHash });
      const f = await twStep(b, "org", { action: "fund", amount: 10 });
      b.steps.push({ label: "$10 test USDC funded into the escrow", tx: f });
      b.stage = "funded";
      onRole("org");
      return b;
    });

  const act = (label: string, role: keyof Keys, action: Record<string, unknown>, stage: Stage, next?: SandboxRole) =>
    run(label, async () => {
      const b = { ...box!, steps: [...box!.steps] };
      const tx = await twStep(b, role, action);
      b.steps.push({ label, tx });
      b.stage = stage;
      if (next) onRole(next);
      return b;
    });

  if (!box?.contractId)
    return (
      <div className="card pad grid" style={{ gap: 10, boxShadow: "none", border: "1px dashed var(--line, #d9cbb8)" }}>
        <b>Try every role in a sandbox</b>
        <div className="note">
          Your browser makes five testnet keys (charity, approver, release signer, resolver, supplier) and keeps them only here.
          WhiteDon deploys a $10 Trustless Work escrow for them; then you click through the roles above and each step is signed in this
          browser by that role&apos;s own key. No wallet needed. About 30 seconds.
        </div>
        <button className="btn" style={{ justifySelf: "start" }} disabled={!!busy} onClick={create}>{busy ?? "Create my sandbox escrow"}</button>
        {err && <div className="note" style={{ color: "var(--bad, #b42318)" }}>{err}</div>}
      </div>
    );

  const p = Object.fromEntries(Object.entries(box.keys).map(([k, s]) => [k, pub(s)])) as Keys;
  const s = box.stage;
  const who = role === "org" ? "org" : role;
  const actions: { show: boolean; el: React.ReactNode }[] = [
    { show: who === "org" && s === "funded", el: <button className="btn sm" onClick={() => act("Charity marked the delivery done (with evidence)", "org", { action: "deliver", index: 0, evidence: "sandbox: invoice and delivery photo" }, "delivered", "approver")}>As the charity: mark delivered</button> },
    { show: who === "approver" && s === "delivered", el: <button className="btn sm" onClick={() => act("Approver approved the delivery (1st signature)", "approver", { action: "approve", index: 0 }, "approved", "releaseSigner")}>Approve (1st signature)</button> },
    { show: who === "approver" && (s === "delivered" || s === "approved"), el: <button className="btn ghost sm" onClick={() => act("Approver opened a dispute", "approver", { action: "dispute", index: 0, reason: "sandbox: the photo does not match the invoice" }, "disputed", "resolver")}>Dispute</button> },
    { show: who === "releaseSigner" && s === "approved", el: <button className="btn sm" onClick={() => act("Release signer paid the supplier (2nd signature)", "releaseSigner", { action: "release", index: 0 }, "released")}>Release $10 to the supplier</button> },
    { show: who === "resolver" && s === "disputed", el: <button className="btn sm" onClick={() => act("Resolver ruled: pay the supplier", "resolver", { action: "resolve", index: 0, distributions: [{ address: p.supplier, amount: 10 }] }, "resolved")}>Rule: pay the supplier</button> },
    { show: who === "resolver" && s === "disputed", el: <button className="btn ghost sm" onClick={() => act("Resolver ruled: refund the donor", "resolver", { action: "resolve", index: 0, distributions: [{ address: p.org, amount: 10 }] }, "resolved")}>Rule: refund the donor</button> },
  ];
  const mine = actions.filter((a) => a.show);
  const nextHint: Record<Stage, string> = {
    new: "",
    funded: "Next: the charity marks the delivery done.",
    delivered: "Next: the approver approves or disputes.",
    approved: "Next: the release signer pays (or the approver can still dispute).",
    released: "Done: two different people signed before the supplier was paid.",
    disputed: "Next: the independent resolver rules.",
    resolved: "Done: the resolver settled the dispute on chain.",
  };
  return (
    <div className="card pad grid" style={{ gap: 10, boxShadow: "none", border: "1px dashed var(--line, #d9cbb8)" }}>
      <div className="row between wrap" style={{ gap: 8 }}>
        <b>Sandbox escrow · keys live only in this browser</b>
        <span className="row" style={{ gap: 8 }}>
          <a className="x note mono" href={expert("contract", box.contractId)} target="_blank" rel="noreferrer">{short(box.contractId)}</a>
          <button className="chip" onClick={() => save(null)}>Start over</button>
        </span>
      </div>
      <div className="row wrap" style={{ gap: 6 }}>
        <button className={"chip " + (who === "org" ? "brand" : "")} onClick={() => onRole("org")}>Charity · {short(p.org)}</button>
        <span className="chip">Approver · {short(p.approver)}</span>
        <span className="chip">Release signer · {short(p.releaseSigner)}</span>
        <span className="chip">Resolver · {short(p.resolver)}</span>
        <span className="chip">Supplier · {short(p.supplier)}</span>
      </div>
      <div className="note"><b>{nextHint[s]}</b> You are acting as the <b>{who === "org" ? "charity" : who === "releaseSigner" ? "release signer" : who}</b>.</div>
      {busy ? <span className="note">{busy}</span> : mine.length ? <div className="row wrap" style={{ gap: 8 }}>{mine.map((a, i) => <span key={i}>{a.el}</span>)}</div> : (s !== "released" && s !== "resolved") && <span className="note">This role has nothing to sign at this step. Pick the role named above.</span>}
      {err && <div className="note" style={{ color: "var(--bad, #b42318)" }}>{err}</div>}
      <div className="grid" style={{ gap: 4 }}>
        {box.steps.map((st, i) => (
          <div key={i} className="row between note"><span>✓ {st.label}</span>{st.tx && <a className="x mono" href={expert("tx", st.tx)} target="_blank" rel="noreferrer">{st.tx.slice(0, 8)}…</a>}</div>
        ))}
      </div>
    </div>
  );
}

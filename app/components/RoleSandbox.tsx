"use client";
// Role sandbox: the whole WhiteDon story without anyone's real keys. This browser makes six testnet
// keys (donor, charity, approver, release signer, resolver, supplier) and keeps them in localStorage
// only. The donor funds a Trustless Work escrow; the charity signs a purchase order's hash onto
// Stellar; the supplier confirms it with its own key; the charity delivers with the invoice's hash;
// the approver and the release signer sign; the supplier is paid. WhiteDon's server only builds
// unsigned transactions for public addresses; every step is signed here by the role that acts.
import { useEffect, useState } from "react";
import { Asset, Horizon, Keypair, Memo, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { HORIZON, PASSPHRASE, TXAU, USDC, expert } from "@/lib/stellar";
import { Buffer } from "buffer";
import { consentMessage } from "@/lib/consent";

type Keys = { donor: string; org: string; approver: string; releaseSigner: string; resolver: string; supplier: string };
type Step = { label: string; tx?: string; who?: keyof Keys };
type Order = { record: string; hash: string; confirmHash?: string; invoiceHash?: string };
type Box = { keys: Keys; contractId: string | null; stage: Stage; steps: Step[]; order?: Order };
type Stage = "new" | "funded" | "ordered" | "confirmed" | "delivered" | "approved" | "released" | "disputed" | "resolved";
const KEY = "whitedon-role-sandbox-v2";
export const SANDBOX_ROLES = ["approver", "releaseSigner", "resolver"] as const;
export type SandboxRole = (typeof SANDBOX_ROLES)[number] | "org" | "donor" | "supplier";
export const ROLE_NAME: Record<SandboxRole, string> = { donor: "Donor", org: "Charity", supplier: "Supplier", approver: "Approver", releaseSigner: "Release signer", resolver: "Resolver" };
const ORDER_LINE = "2 x Hygiene kit (piece) @ 5";

const pub = (s: string) => Keypair.fromSecret(s).publicKey();
const short = (a: string) => a.slice(0, 4) + "…" + a.slice(-4);
async function sha256Hex(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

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
/** A wallet-signed proof, as on the real pages: a no-op transaction whose memo is a SHA-256. */
async function proof(secret: string, hashHex: string) {
  const hz = new Horizon.Server(HORIZON);
  const acct = await hz.loadAccount(pub(secret));
  const tx = new TransactionBuilder(acct, { fee: "1000", networkPassphrase: PASSPHRASE })
    .addOperation(Operation.bumpSequence({ bumpTo: acct.sequenceNumber() }))
    .addMemo(Memo.hash(hashHex))
    .setTimeout(120)
    .build();
  tx.sign(Keypair.fromSecret(secret));
  return (await hz.submitTransaction(tx)).hash;
}

export function useSandbox() {
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => {
    try {
      const b = JSON.parse(localStorage.getItem(KEY) ?? "null");
      setBox(b?.keys?.donor ? b : null);
    } catch {}
  }, []);
  const save = (b: Box | null) => {
    setBox(b);
    if (b) localStorage.setItem(KEY, JSON.stringify(b));
    else localStorage.removeItem(KEY);
  };
  return { box, save };
}

/** Which role acts next at each stage (the page highlights it). */
export const NEXT_ROLE: Record<Stage, SandboxRole | null> = {
  new: "donor", funded: "org", ordered: "supplier", confirmed: "org", delivered: "approver", approved: "releaseSigner", released: null, disputed: "resolver", resolved: null,
};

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
      const keys: Keys = { donor: "", org: "", approver: "", releaseSigner: "", resolver: "", supplier: "" };
      for (const k of Object.keys(keys) as (keyof Keys)[]) keys[k] = Keypair.random().secret();
      const b: Box = { keys, contractId: null, stage: "new", steps: [] };
      const p = Object.fromEntries(Object.entries(keys).map(([k, s]) => [k, pub(s)])) as Keys;
      setBusy("1/4 Creating six testnet accounts…");
      await Promise.all(Object.values(p).map((a) => fetch("https://friendbot.stellar.org/?addr=" + a).then((r) => { if (!r.ok) throw new Error("Friendbot did not create an account. Try again in a minute."); })));
      // the donor holds test USDC (the faucet also needs the TXAU line); the supplier and the charity can receive USDC
      setBusy("2/4 Adding test USDC trustlines…");
      const hz = new Horizon.Server(HORIZON);
      const lines = [["donor", [new Asset(USDC.code, USDC.issuer), new Asset("TXAU", TXAU.issuer)]], ["supplier", [new Asset(USDC.code, USDC.issuer)]], ["org", [new Asset(USDC.code, USDC.issuer)]]] as const;
      for (const [k, assets] of lines) {
        const acct = await hz.loadAccount(p[k]);
        const tb = new TransactionBuilder(acct, { fee: "10000", networkPassphrase: PASSPHRASE });
        for (const a of assets) tb.addOperation(Operation.changeTrust({ asset: a }));
        const tx = tb.setTimeout(120).build();
        tx.sign(Keypair.fromSecret(keys[k]));
        await hz.submitTransaction(tx);
      }
      setBusy("3/4 Getting test USDC for the donor…");
      const message = consentMessage("Get free test funds", p.donor, "Send test XLM, mock gold and test USDC to this wallet.");
      const signature = Buffer.from(Keypair.fromSecret(keys.donor).sign(Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("Stellar Signed Message:\n" + message))))).toString("base64");
      await post("/api/stellar/faucet", { address: p.donor, consent: { message, signature } });
      setBusy("4/4 The charity deploys its escrow…");
      const { unsignedXdr } = await post<{ unsignedXdr: string }>("/api/tw/sandbox", { org: p.org, approver: p.approver, releaseSigner: p.releaseSigner, resolver: p.resolver, supplier: p.supplier });
      const d = await post<{ txHash: string; contractId?: string; escrow?: { contractId?: string } }>("/api/tw/send", { signedXdr: signWith(unsignedXdr, keys.org) });
      b.contractId = d.contractId ?? d.escrow?.contractId ?? null;
      if (!b.contractId) throw new Error("The escrow was deployed but its address did not come back. Try again.");
      b.steps.push({ label: "The charity deployed a Trustless Work escrow (one $10 delivery, receiver: the supplier)", tx: d.txHash, who: "org" });
      onRole("donor");
      return b;
    });

  const act = (label: string, who: keyof Keys, f: (b: Box) => Promise<string>, stage: Stage) =>
    run(label, async () => {
      const b: Box = { ...box!, steps: [...box!.steps], order: box!.order ? { ...box!.order } : undefined };
      const tx = await f(b);
      b.steps.push({ label, tx, who });
      b.stage = stage;
      const next = NEXT_ROLE[stage];
      if (next) onRole(next);
      return b;
    });
  const tw = (action: Record<string, unknown>, who: keyof Keys) => (b: Box) => twStep(b, who, action);

  if (!box?.contractId)
    return (
      <div className="card pad grid" style={{ gap: 10, boxShadow: "none", border: "1px dashed var(--line, #d9cbb8)" }}>
        <b>Play every role on testnet</b>
        <div className="note">
          Your browser makes six testnet keys (donor, charity, approver, release signer, resolver, supplier) and keeps them only here. The charity
          deploys a $10 Trustless Work escrow; then you play each step, signed in this browser by that role&apos;s own key. No wallet needed. About 30 seconds.
        </div>
        <button className="btn" style={{ justifySelf: "start" }} disabled={!!busy} onClick={create}>{busy ?? "Create my sandbox"}</button>
        {err && <div className="note" style={{ color: "var(--bad, #b42318)" }}>{err}</div>}
      </div>
    );

  const p = Object.fromEntries(Object.entries(box.keys).map(([k, s]) => [k, pub(s)])) as Keys;
  const s = box.stage;
  const who = role;
  const placeOrder = async (b: Box) => {
    const record = `whitedon-po|SANDBOX|escrow:${b.contractId}|milestone:0|supplier:${p.supplier}|${ORDER_LINE}|total:10|date:${new Date().toISOString().slice(0, 10)}`;
    b.order = { record, hash: await sha256Hex(record) };
    return proof(b.keys.org, b.order.hash);
  };
  const confirmOrder = async (b: Box) => {
    b.order!.confirmHash = await sha256Hex(`whitedon-po-confirm|SANDBOX|${b.order!.hash}`);
    return proof(b.keys.supplier, b.order!.confirmHash);
  };
  const deliver = async (b: Box) => {
    // a stand-in invoice, matching the order line; its hash travels in the escrow's evidence field
    b.order!.invoiceHash = await sha256Hex(`sandbox-invoice|${ORDER_LINE}|supplier:${p.supplier}|order:${b.order!.hash}`);
    return twStep(b, "org", { action: "deliver", index: 0, evidence: `order sha256:${b.order!.hash} · invoice sha256:${b.order!.invoiceHash} · delivery photo: sandbox` });
  };
  const actions: { show: boolean; el: React.ReactNode }[] = [
    { show: who === "donor" && s === "new", el: <button className="btn sm" onClick={() => act("The donor gave $10 test USDC into the escrow", "donor", tw({ action: "fund", amount: 10 }, "donor"), "funded")}>Give $10 into the escrow</button> },
    { show: who === "org" && s === "funded", el: <button className="btn sm" onClick={() => act("The charity signed a purchase order's hash onto Stellar (before buying)", "org", placeOrder, "ordered")}>Place the purchase order</button> },
    { show: who === "supplier" && s === "ordered", el: <button className="btn sm" onClick={() => act("The supplier confirmed the order with its own key", "supplier", confirmOrder, "confirmed")}>Confirm the order</button> },
    { show: who === "org" && s === "confirmed", el: <button className="btn sm" onClick={() => act("The charity marked the delivery done, with the order and invoice hashes", "org", deliver, "delivered")}>Mark delivered (invoice + photo)</button> },
    { show: who === "approver" && s === "delivered", el: <button className="btn sm" onClick={() => act("The approver approved the delivery (1st signature)", "approver", tw({ action: "approve", index: 0 }, "approver"), "approved")}>Approve (1st signature)</button> },
    { show: who === "approver" && (s === "delivered" || s === "approved"), el: <button className="btn ghost sm" onClick={() => act("The approver opened a dispute", "approver", tw({ action: "dispute", index: 0, reason: "sandbox: the photo does not match the invoice" }, "approver"), "disputed")}>Dispute</button> },
    { show: who === "releaseSigner" && s === "approved", el: <button className="btn sm" onClick={() => act("The release signer paid the supplier (2nd signature)", "releaseSigner", tw({ action: "release", index: 0 }, "releaseSigner"), "released")}>Release $10 to the supplier</button> },
    { show: who === "resolver" && s === "disputed", el: <button className="btn sm" onClick={() => act("The resolver ruled: pay the supplier", "resolver", tw({ action: "resolve", index: 0, distributions: [{ address: p.supplier, amount: 10 }] }, "resolver"), "resolved")}>Rule: pay the supplier</button> },
    { show: who === "resolver" && s === "disputed", el: <button className="btn ghost sm" onClick={() => act("The resolver ruled: refund to the donor", "resolver", tw({ action: "resolve", index: 0, distributions: [{ address: p.donor, amount: 10 }] }, "resolver"), "resolved")}>Rule: refund the donor</button> },
  ];
  const mine = actions.filter((a) => a.show);
  const nextHint: Record<Stage, string> = {
    new: "Next: the donor gives $10 into the escrow.",
    funded: "Next: the charity places a purchase order before buying.",
    ordered: "Next: the supplier confirms the order.",
    confirmed: "Next: the charity delivers, with the invoice and a photo.",
    delivered: "Next: the approver approves or disputes.",
    approved: "Next: the release signer pays (or the approver can still dispute).",
    released: "Done: the order came first, two different people signed, and the escrow paid the supplier directly.",
    disputed: "Next: the independent resolver rules.",
    resolved: "Done: the resolver settled the dispute on chain.",
  };
  const roles = Object.keys(ROLE_NAME) as SandboxRole[];
  const keyOf = (r: SandboxRole): keyof Keys => r;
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
        {roles.map((r) => (
          <button key={r} type="button" aria-pressed={who === r} className={"chip " + (who === r ? "brand" : "")} onClick={() => onRole(r)}>
            {NEXT_ROLE[s] === r ? "● " : ""}{ROLE_NAME[r]} · <a className="mono" href={expert("account", p[keyOf(r)])} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>{short(p[keyOf(r)])}</a>
          </button>
        ))}
      </div>
      <div className="note"><b>{nextHint[s]}</b> You are acting as the <b>{ROLE_NAME[who].toLowerCase()}</b>.</div>
      {busy ? <span className="note">{busy}</span> : mine.length ? <div className="row wrap" style={{ gap: 8 }}>{mine.map((a, i) => <span key={i}>{a.el}</span>)}</div> : (s !== "released" && s !== "resolved") && <span className="note">This role has nothing to sign at this step. Pick the role marked ●.</span>}
      {err && <div className="note" style={{ color: "var(--bad, #b42318)" }}>{err}</div>}
      <div className="grid" style={{ gap: 4 }}>
        {box.steps.map((st, i) => (
          <div key={i} className="row between note"><span>✓ {st.label}</span>{st.tx && <a className="x mono" href={expert("tx", st.tx)} target="_blank" rel="noreferrer">{st.tx.slice(0, 8)}…</a>}</div>
        ))}
      </div>
      {box.order && (
        <details className="audit-more">
          <summary>The purchase order record and its hashes</summary>
          <div className="mono note" style={{ wordBreak: "break-all", fontSize: 11 }}>
            {box.order.record}<br />order sha256 {box.order.hash}
            {box.order.confirmHash && <><br />confirm sha256 {box.order.confirmHash}</>}
            {box.order.invoiceHash && <><br />invoice sha256 {box.order.invoiceHash}</>}
          </div>
        </details>
      )}
    </div>
  );
}

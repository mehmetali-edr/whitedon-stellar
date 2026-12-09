"use client";
// In-kind giving UI: need lists, the pledge box with the Auditor's live check,
// and shipment cards with their delivery timeline.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { metaById } from "@/lib/catalog";
import { usd } from "@/lib/chain";
import { itemTr, itemValue, remaining, STATUS_TR, type PublicShipment } from "@/lib/inkindTypes";
import { inkindAction, useInkind } from "@/lib/useInkind";
import { TxLink, ago } from "./Bits";

const city = (campaign: number) => metaById(campaign)?.location.split(",")[0] ?? "depo";
const ctitle = (campaign: number) => metaById(campaign)?.title ?? `Kampanya #${campaign}`;

/** Turkish dative for a city name: Malatya'ya, Kars'a, Rize'ye, Muğla'ya, Diyarbakır'a. */
export function toCity(name: string) {
  const v = [...name.toLocaleLowerCase("tr")].reverse().find((c) => "aeıioöuü".includes(c)) ?? "a";
  const back = "aıou".includes(v);
  const endsVowel = "aeıioöuü".includes(name.slice(-1).toLocaleLowerCase("tr"));
  return `${name}'${endsVowel ? "y" : ""}${back ? "a" : "e"}`;
}

export function NeedList({ campaign, onPick }: { campaign: number; onPick?: (item: string) => void }) {
  const data = useInkind();
  const needs = data?.needs.filter((n) => n.campaign === campaign) ?? [];
  if (!data) return <div className="note">İhtiyaç listesi yükleniyor…</div>;
  if (!needs.length) return <div className="note">Bu kampanya şu an eşya bağışı kabul etmiyor; nakit bağış yapabilirsin.</div>;
  return (
    <div className="grid" style={{ gap: 12 }}>
      {needs.map((n) => {
        const onWay = data.shipments.filter((s) => s.campaign === campaign && s.item === n.item && s.status !== "received").reduce((a, s) => a + s.qty, 0);
        const left = remaining({ needs: data.needs, shipments: data.shipments }, campaign, n.item);
        return (
          <div key={n.item} className="need">
            <div className="row between wrap" style={{ gap: 8 }}>
              <b>{itemTr(n.item)}</b>
              <span className="note">{n.received} / {n.target} geldi{onWay ? ` · ${onWay} yolda` : ""}</span>
            </div>
            <div className="need-bar">
              <i className="got" style={{ width: Math.min(100, (n.received / n.target) * 100) + "%" }} />
              <i className="way" style={{ width: Math.min(100 - Math.min(100, (n.received / n.target) * 100), (onWay / n.target) * 100) + "%" }} />
            </div>
            <div className="row between">
              <span className={`note ${left === 0 ? "need-full" : ""}`}>{left === 0 ? "İhtiyaç karşılandı ✓" : `${left} adet daha gerekiyor`}</span>
              {onPick && left > 0 && <button className="btn ghost sm" onClick={() => onPick(n.item)}>Gönder</button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

type Check = { ok: boolean; left: number; note: string; alts: { campaign: number; title: string; city: string; left: number }[] };

export function PledgeBox({ campaign: initial, item: initialItem }: { campaign: number; item?: string }) {
  const data = useInkind();
  const [campaign, setCampaign] = useState(initial);
  const needs = useMemo(() => data?.needs.filter((n) => n.campaign === campaign) ?? [], [data, campaign]);
  const [item, setItem] = useState(initialItem ?? "");
  const [qty, setQty] = useState(10);
  const [check, setCheck] = useState<Check | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [made, setMade] = useState<PublicShipment | null>(null);

  useEffect(() => setCampaign(initial), [initial]);
  useEffect(() => {
    if (initialItem) setItem(initialItem);
  }, [initialItem]);
  useEffect(() => {
    if (!item && needs[0]) setItem(needs[0].item);
  }, [needs, item]);

  // The Auditor looks at the pledge as it is typed.
  useEffect(() => {
    if (!item || !(qty > 0)) return setCheck(null);
    const id = setTimeout(async () => {
      try {
        const r = await fetch("/api/inkind", { method: "POST", body: JSON.stringify({ action: "check", campaign, item, qty }) });
        setCheck(await r.json());
      } catch {}
    }, 250);
    return () => clearTimeout(id);
  }, [campaign, item, qty]);

  async function send(c = campaign, q = qty) {
    setBusy(true);
    setErr(null);
    try {
      const j = await inkindAction<{ shipment: PublicShipment }>({ action: "pledge", campaign: c, item, qty: q });
      setMade(j.shipment);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (made) {
    const live = data?.shipments.find((s) => s.code === made.code) ?? made;
    return (
      <div className="grid" style={{ gap: 12 }}>
        <ShipmentCard s={live} />
        <button className="btn ghost sm" style={{ justifySelf: "start" }} onClick={() => setMade(null)}>Başka eşya gönder</button>
      </div>
    );
  }
  if (!needs.length) return <div className="note">Bu kampanya şu an eşya bağışı kabul etmiyor.</div>;
  return (
    <div className="grid" style={{ gap: 12 }}>
      <label className="grid" style={{ gap: 6 }}>
        <span className="note">Ne göndereceksin?</span>
        <select className="input" value={item} onChange={(e) => setItem(e.target.value)}>
          {needs.map((n) => <option key={n.item} value={n.item}>{itemTr(n.item)}</option>)}
        </select>
      </label>
      <label className="grid" style={{ gap: 6 }}>
        <span className="note">Kaç adet?</span>
        <input className="input" type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, Math.floor(Number(e.target.value))))} />
      </label>
      {item && <div className="note">Yaklaşık değeri: <b>{usd(itemValue(item, qty))}</b></div>}
      {check && (
        <div className={`verdict ${check.ok ? "fair" : "hold"}`} style={{ fontSize: 13.5 }}>
          <b>🛡 Denetçi:</b> {check.note}
          {!check.ok && (
            <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
              {check.left > 0 && <button className="btn sm" disabled={busy} onClick={() => { setQty(check.left); send(campaign, check.left); }}>Sadece {check.left} adet gönder</button>}
              {check.alts.slice(0, 2).map((a) => (
                <button key={a.campaign} className="btn ghost sm" disabled={busy} onClick={() => { setCampaign(a.campaign); }}>
                  {a.title.includes(a.city) ? a.title : `${a.title} (${a.city})`} · {a.left} bekliyor
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {campaign !== initial && <div className="note">Gönderi <b>{ctitle(campaign)}</b> kampanyasına yapılacak.</div>}
      <button className="btn" disabled={busy || !check?.ok} onClick={() => send()}>
        {busy ? "Hazırlanıyor…" : `${qty} adet ${item ? itemTr(item) : "eşya"} göndereceğim`}
      </button>
      {err && <div className="verdict hold">{err}</div>}
      <div className="note" style={{ fontSize: 12 }}>Sana bir kargo kodu vereceğiz. Kolinin üstüne yazman yeterli; depo teslim aldığında sana haber veririz.</div>
    </div>
  );
}

export function ShipmentCard({ s, depot = false }: { s: PublicShipment; depot?: boolean }) {
  const [tracking, setTracking] = useState("");
  const [busy, setBusy] = useState(false);
  const steps = ["pledged", "shipped", "received"] as const;
  const at = steps.indexOf(s.status);
  const where = city(s.campaign);
  const got = s.receivedQty ?? 0;

  async function ship() {
    setBusy(true);
    try {
      await inkindAction({ action: "ship", code: s.code, tracking });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`card pad ship ${s.status}`}>
      <div className="row between wrap" style={{ gap: 8 }}>
        <div>
          <div className="note">{ctitle(s.campaign)} · {ago(Math.floor(s.createdAt / 1000))}</div>
          <b style={{ fontSize: 17 }}>{s.qty} × {itemTr(s.item)}</b>
        </div>
        <span className="ship-code mono" title="Kargo kodu">{s.code}</span>
      </div>

      <ol className="ship-steps">
        {steps.map((k, i) => (
          <li key={k} className={i <= at ? "on" : ""}><i>{i < at || s.status === "received" ? "✓" : i + 1}</i>{STATUS_TR[k]}</li>
        ))}
      </ol>

      {s.status === "pledged" && !depot && s.mine && (
        <div className="grid" style={{ gap: 8 }}>
          <div className="note">
            Koliyi şu adrese gönder: <b>WhiteDon Yardım Deposu, {where}</b>. Kolinin üstüne <b className="mono">{s.code}</b> yaz.
          </div>
          <div className="row">
            <input className="input" placeholder="Kargo takip no (isteğe bağlı)" value={tracking} onChange={(e) => setTracking(e.target.value)} />
            <button className="btn sm" disabled={busy} onClick={ship}>Kargoya verdim</button>
          </div>
        </div>
      )}
      {s.status === "shipped" && <div className="note">Kolin yolda{s.tracking ? ` (takip no ${s.tracking})` : ""}. Depo teslim alınca burada göreceksin.</div>}
      {s.status === "received" && (
        <div className="ship-done">
          {s.condition === "damaged"
            ? <>Kolin {toCity(where)} ulaştı ama depo hasarlı olarak kaydetti.</>
            : <><b>{got} {itemTr(s.item).toLocaleLowerCase("tr")} {toCity(where)} ulaştı!</b> {s.mine && "Teşekkürler."}</>}
          {s.redirect && <div className="note">İhtiyaç fazlası {s.redirect.qty} adet, {ctitle(s.redirect.to)} kampanyasına yönlendirildi. {s.redirect.memoTx && <TxLink sig={s.redirect.memoTx} />}</div>}
          {s.mine && s.condition !== "damaged" && <div className="ship-badge">★ <b>Eşya Elçisi</b> rozeti kazandın</div>}
          {s.memoTx && <div className="note">Teslim kaydı: <TxLink sig={s.memoTx} label="Teslimatı doğrula" /></div>}
        </div>
      )}
      {s.notes.length > 0 && (
        <details className="audit-more">
          <summary>Denetçi notları ({s.notes.length})</summary>
          <ul className="ship-notes">{s.notes.map((n, i) => <li key={i}>{n.replace(/^Denetçi: /, "")}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

/** "Your blankets reached Malatya" toast, once per delivered shipment. */
export function DeliveryToast() {
  const data = useInkind();
  const [show, setShow] = useState<PublicShipment | null>(null);
  useEffect(() => {
    if (!data) return;
    const seen: string[] = JSON.parse(localStorage.getItem("whitedon-seen-deliveries") ?? "[]");
    const fresh = data.shipments.find((s) => s.mine && s.status === "received" && !seen.includes(s.code));
    if (fresh) {
      setShow(fresh);
      localStorage.setItem("whitedon-seen-deliveries", JSON.stringify([...seen, fresh.code]));
    }
  }, [data]);
  useEffect(() => {
    if (!show) return;
    const id = setTimeout(() => setShow(null), 9000);
    return () => clearTimeout(id);
  }, [show]);
  if (!show) return null;
  return (
    <div className="card toast delivery-toast" role="status">
      <span style={{ fontSize: 26 }}>📦</span>
      <div>
        <b>{show.receivedQty ?? show.qty} {itemTr(show.item).toLocaleLowerCase("tr")} {toCity(city(show.campaign))} ulaştı!</b>
        <div className="note">{ctitle(show.campaign)} deposu teslim aldı. <Link className="x" href="/esya">Gönderilerim →</Link></div>
      </div>
      <button className="btn ghost sm" onClick={() => setShow(null)}>Kapat</button>
    </div>
  );
}

/** Campaign page block: what the campaign needs, and the pledge box. */
export function InkindSection({ campaign }: { campaign: number }) {
  const data = useInkind();
  const [pick, setPick] = useState<string | undefined>();
  const [open, setOpen] = useState(false);
  if (data && !data.needs.some((n) => n.campaign === campaign)) return null;
  return (
    <div className="card pad grid" style={{ gap: 14 }}>
      <div className="row between wrap" style={{ gap: 8 }}>
        <h2 style={{ fontSize: 19 }}>Eşya ile destek ol</h2>
        <Link href="/esya" className="btn ghost sm">Gönderilerim</Link>
      </div>
      <p className="note" style={{ margin: 0 }}>Para yerine eşya da gönderebilirsin. Denetçi, ihtiyacı aşan gönderileri önceden uyarır ve fazlayı ihtiyacı olan başka kampanyaya yönlendirir.</p>
      <NeedList campaign={campaign} onPick={(i) => { setPick(i); setOpen(true); }} />
      {open ? (
        <div className="pledge">
          <PledgeBox campaign={campaign} item={pick} />
        </div>
      ) : (
        <button className="btn" style={{ justifySelf: "start" }} onClick={() => setOpen(true)}>Eşya gönder</button>
      )}
    </div>
  );
}

/** "Eşya Elçisi" badge for the badges page, earned by a delivered in-kind gift. */
export function InkindBadge() {
  const data = useInkind();
  const got = data?.shipments.filter((s) => s.mine && s.status === "received" && s.condition !== "damaged") ?? [];
  const units = got.reduce((a, s) => a + (s.receivedQty ?? 0), 0);
  return (
    <div className={`card pad inkind-badge ${got.length ? "owned" : ""}`}>
      <span className="ib-icon">📦</span>
      <div>
        <b>Eşya Elçisi</b>
        <div className="note">
          {got.length
            ? `${got.length} gönderin, toplam ${units} adet eşya ihtiyaç sahiplerine ulaştı.`
            : <>Eşya bağışın depoya ulaştığında bu rozet açılır. <Link className="x" href="/esya">Eşya gönder →</Link></>}
        </div>
      </div>
    </div>
  );
}

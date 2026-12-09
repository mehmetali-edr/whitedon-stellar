// In-kind giving (ayni bağış), server side. Need lists and shipments live off
// chain in .data/inkind.json. When a depot confirms a delivery (or moves a
// surplus on), the org key writes a short memo transaction so the receipt has
// the same public "Doğrula" proof as a cash gift.
import "server-only";
import fs from "node:fs";
import path from "node:path";
import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";
import { keys, sendTx } from "./server";
import { metaById } from "./catalog";
import { itemTr, remaining, type InkindState, type Need, type Shipment } from "./inkindTypes";

const DATA_DIR = process.env.VERCEL ? "/tmp/whitedon-data" : path.resolve(process.cwd(), ".data");
const FILE = path.join(DATA_DIR, "inkind.json");
const MEMO = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

/** Starting need lists (item = prices.json name). Some are nearly full so the surplus check is easy to show. */
const SEED: Need[] = [
  { campaign: 1, item: "Thermal blanket", target: 400, received: 372 },
  { campaign: 1, item: "Family tent (4-person)", target: 120, received: 64 },
  { campaign: 1, item: "Hygiene kit", target: 600, received: 210 },
  { campaign: 1, item: "Food parcel (family, 1 week)", target: 300, received: 140 },
  { campaign: 2, item: "Children's book", target: 2500, received: 1180 },
  { campaign: 2, item: "Bookshelf (oak)", target: 20, received: 6 },
  { campaign: 3, item: "Roof tile bundle", target: 400, received: 150 },
  { campaign: 3, item: "Roof insulation (m²)", target: 600, received: 0 },
  { campaign: 4, item: "Pet food (15 kg bag)", target: 200, received: 88 },
  { campaign: 4, item: "Insulated kennel", target: 120, received: 41 },
  { campaign: 4, item: "Thermal blanket", target: 150, received: 30 },
  { campaign: 5, item: "Pine / oak sapling", target: 10000, received: 4200 },
  { campaign: 8, item: "Thermal blanket", target: 200, received: 35 },
  { campaign: 8, item: "Family tent (4-person)", target: 80, received: 12 },
  { campaign: 8, item: "Food parcel (family, 1 week)", target: 160, received: 20 },
];

export function readInkind(): InkindState {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch {
    return { needs: structuredClone(SEED), shipments: [] };
  }
}
function save(s: InkindState) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(s, null, 2));
}

const city = (campaign: number) => metaById(campaign)?.location.split(",")[0] ?? "kampanya deposu";
const title = (campaign: number) => metaById(campaign)?.title ?? `Kampanya #${campaign}`;
/** "Sel yardımı: Rize (Rize)" reads badly; name the city only when the title lacks it. */
const place = (campaign: number) => (title(campaign).includes(city(campaign)) ? title(campaign) : `${title(campaign)} (${city(campaign)})`);

function newCode(s: InkindState) {
  const abc = "ABCDEFGHJKLMNPRSTUVYZ23456789";
  let c = "";
  do c = "WD-" + Array.from({ length: 5 }, () => abc[Math.floor(Math.random() * abc.length)]).join("");
  while (s.shipments.some((x) => x.code === c));
  return c;
}

/** Other campaigns that still need this item, most-needed first. */
export function alternatives(s: InkindState, item: string, except: number) {
  return s.needs
    .filter((n) => n.item === item && n.campaign !== except && metaById(n.campaign))
    .map((n) => ({ campaign: n.campaign, title: title(n.campaign), city: city(n.campaign), left: remaining(s, n.campaign, item) }))
    .filter((a) => a.left > 0)
    .sort((a, b) => b.left - a.left);
}

/** Auditor look at a pledge before it is accepted: is it still needed here? */
export function checkPledge(campaign: number, item: string, qty: number) {
  const s = readInkind();
  const left = remaining(s, campaign, item);
  const alts = alternatives(s, item, campaign);
  if (!s.needs.some((n) => n.campaign === campaign && n.item === item))
    return { ok: false, left: 0, alts, note: `${title(campaign)} ${itemTr(item)} istemiyor.` };
  if (qty <= left) return { ok: true, left, alts, note: `${title(campaign)} için hâlâ ${left} adet ${itemTr(item)} gerekiyor.` };
  return {
    ok: false,
    left,
    alts,
    note: left > 0
      ? `Bu kampanyanın sadece ${left} adet daha ${itemTr(item)} ihtiyacı var. Fazlası depoda bekler.${alts[0] ? ` ${place(alts[0].campaign)} ${alts[0].left} adet bekliyor.` : ""}`
      : `Bu kampanyanın ${itemTr(item)} ihtiyacı doldu.${alts[0] ? ` ${place(alts[0].campaign)} hâlâ ${alts[0].left} adet bekliyor.` : ""}`,
  };
}

export function pledge(guest: string, campaign: number, item: string, qty: number) {
  qty = Math.floor(qty);
  if (!(qty > 0) || qty > 10000) throw new Error("Geçerli bir adet gir.");
  const chk = checkPledge(campaign, item, qty);
  if (!chk.ok) throw Object.assign(new Error(chk.note), { alts: chk.alts, left: chk.left });
  const s = readInkind();
  const sh: Shipment = { code: newCode(s), guest, campaign, item, qty, status: "pledged", createdAt: Date.now(), notes: [`Denetçi: ${chk.note}`] };
  s.shipments.push(sh);
  save(s);
  return sh;
}

export function markShipped(guest: string, code: string, tracking: string) {
  const s = readInkind();
  const sh = s.shipments.find((x) => x.code === code && x.guest === guest);
  if (!sh) throw new Error("Gönderi bulunamadı.");
  if (sh.status !== "pledged") throw new Error("Bu gönderi zaten yolda.");
  sh.status = "shipped";
  sh.tracking = tracking.trim().slice(0, 40) || undefined;
  sh.shippedAt = Date.now();
  save(s);
  return sh;
}

async function memo(text: string) {
  const org = keys.org;
  const ix = new TransactionInstruction({ programId: MEMO, keys: [{ pubkey: org.publicKey, isSigner: true, isWritable: false }], data: Buffer.from(text, "utf8") });
  return sendTx(new Transaction().add(ix), [org]);
}

/** Depot confirms what actually arrived. Surplus over the need is flagged for redirect. */
export async function receive(code: string, receivedQty: number, condition: "ok" | "damaged") {
  const s = readInkind();
  const sh = s.shipments.find((x) => x.code === code.trim().toUpperCase());
  if (!sh) throw new Error("Bu kargo koduyla bir gönderi yok.");
  if (sh.status === "received") throw new Error("Bu gönderi zaten teslim alındı.");
  const n = s.needs.find((x) => x.campaign === sh.campaign && x.item === sh.item)!;
  const got = Math.max(0, Math.floor(receivedQty));
  const usable = condition === "damaged" ? 0 : got;
  const space = Math.max(0, n.target - n.received);
  const counted = Math.min(usable, space);
  const surplus = usable - counted;
  n.received += counted;

  if (got !== sh.qty) sh.notes.push(`Denetçi: ${sh.qty} adet söz verilmişti, ${got} adet geldi.`);
  if (condition === "damaged") sh.notes.push("Denetçi: Depo gönderiyi hasarlı olarak işaretledi; ihtiyaçtan düşülmedi.");
  if (surplus > 0) {
    const alt = alternatives(s, sh.item, sh.campaign)[0];
    sh.notes.push(`Denetçi: ${surplus} adet ihtiyaç fazlası.${alt ? ` Öneri: ${place(alt.campaign)} ${alt.left} adet bekliyor.` : " Şu an ihtiyacı olan başka kampanya yok."}`);
  }
  sh.status = "received";
  sh.surplus = surplus;
  sh.receivedQty = got;
  sh.condition = condition;
  sh.receivedAt = Date.now();
  save(s);
  try {
    sh.memoTx = await memo(`WhiteDon ayni bagis ${sh.code}: kampanya #${sh.campaign}, ${got} x ${sh.item}, ${condition === "ok" ? "saglam" : "hasarli"}`);
    const s2 = readInkind();
    const x = s2.shipments.find((y) => y.code === sh.code);
    if (x) x.memoTx = sh.memoTx;
    save(s2);
  } catch (e) {
    console.warn("[inkind] memo failed:", (e as Error).message);
  }
  return { shipment: sh, surplus };
}

/** Moves the surplus of a delivered shipment to another campaign that needs the item. */
export async function redirectSurplus(code: string, to: number) {
  const s = readInkind();
  const sh = s.shipments.find((x) => x.code === code);
  if (!sh || sh.status !== "received") throw new Error("Önce gönderi teslim alınmalı.");
  if (sh.redirect) throw new Error("Fazla zaten yönlendirildi.");
  const dest = s.needs.find((x) => x.campaign === to && x.item === sh.item);
  if (!dest) throw new Error("Hedef kampanya bu eşyayı istemiyor.");
  const qty = Math.min(sh.surplus ?? 0, Math.max(0, dest.target - dest.received));
  if (!(qty > 0)) throw new Error("Yönlendirilecek fazla yok.");
  dest.received += qty;
  sh.redirect = { to, qty, at: Date.now() };
  sh.notes.push(`Denetçi: ${qty} adet fazla ${title(to)} kampanyasına yönlendirildi.`);
  save(s);
  try {
    const tx = await memo(`WhiteDon ayni bagis ${sh.code}: ${qty} x ${sh.item} fazlasi kampanya #${sh.campaign} -> #${to}`);
    const s2 = readInkind();
    const x = s2.shipments.find((y) => y.code === sh.code);
    if (x?.redirect) x.redirect.memoTx = tx;
    save(s2);
  } catch (e) {
    console.warn("[inkind] memo failed:", (e as Error).message);
  }
  return sh;
}

/** Surplus a received shipment still carries (for the depot screen). */
export function surplusOf(sh: Shipment) {
  return sh.status === "received" && !sh.redirect ? sh.surplus ?? 0 : 0;
}

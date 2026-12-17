// Donor badges, derived from the wallet's own history on Stellar: escrow deposits and zakat
// payments it signed, plus goods the charity confirmed with a signed receipt. There is no badge
// token, so a badge cannot be bought, sold or moved: it is a view of what this wallet did.
import { CATEGORIES, metaById } from "./catalog";

export type Gift = { campaign: number | null; amount: number; tx: string; kind: string; t: number };
export type GoodsReceipt = { campaign: number; item: string; qty: number; memoTx?: string };

export const BADGES = [
  { name: "Helping Hand", sub: "Help directly", tag: "Safe and in the open", tint: "#c2414f" },
  { name: "Cornerstone", sub: "Help children read", tag: "Build a better future", tint: "#3d62c9" },
  { name: "Community Builder", sub: "Help together", tag: "Faith and kindness", tint: "#c99343" },
  { name: "Paw Friend", sub: "Care for animals", tag: "Every life matters", tint: "#3f8a5c" },
  { name: "Sapling", sub: "Grow hope", tag: "A greener tomorrow", tint: "#7e4ab3" },
  { name: "Future Builder", sub: "Invest in tomorrow", tag: "A brighter future", tint: "#5a4cc9" },
];
export const ZAKAT_BADGE = { name: "Zakat Keeper", sub: "Zakat paid on chain", tag: "Pay zakat in the Zakat wallet", tint: "#b4592a" };
export const GOODS_BADGE = { name: "Goods Giver", sub: "Goods received at the depot", tag: "Send goods a campaign needs", tint: "#0b6e50" };

export const LEVELS = [
  { name: "Bronze", min: 0 },
  { name: "Silver", min: 100 },
  { name: "Gold", min: 500 },
];
export const levelFor = (total: number) => [...LEVELS].reverse().find((l) => total >= l.min)!;

export type BadgeView = {
  key: string;
  icon: number | "zakat" | "goods";
  name: string;
  sub: string;
  tag: string;
  tint: string;
  owned: boolean;
  total: number;
  unit: "usd" | "items";
  level?: string;
  next?: { name: string; left: number };
  progress: number;
  proof?: string;
  hint: string;
};

function tier(total: number, owned: boolean) {
  const level = levelFor(total);
  const next = LEVELS[LEVELS.indexOf(level) + 1];
  return {
    level: owned ? level.name : undefined,
    next: owned && next ? { name: next.name, left: next.min - total } : undefined,
    progress: !owned ? 0 : next ? Math.min(1, total / next.min) : 1,
  };
}

export function badgesFor(gifts: Gift[], goods: GoodsReceipt[]): BadgeView[] {
  const out: BadgeView[] = CATEGORIES.map((cat, i) => {
    const mine = gifts.filter((g) => g.campaign !== null && metaById(g.campaign)?.category === i);
    const total = mine.reduce((s, g) => s + g.amount, 0);
    const owned = mine.length > 0;
    return {
      key: cat.key, icon: i, ...BADGES[i], owned, total, unit: "usd" as const, ...tier(total, owned), proof: mine[0]?.tx,
      hint: `Give to a ${cat.label.toLowerCase()} campaign to unlock it.`,
    };
  });
  const zakat = gifts.filter((g) => g.kind === "zakat");
  const zt = zakat.reduce((s, g) => s + g.amount, 0);
  out.push({ key: "zakat", icon: "zakat", ...ZAKAT_BADGE, owned: zakat.length > 0, total: zt, unit: "usd", ...tier(zt, zakat.length > 0), proof: zakat[0]?.tx, hint: "Pay zakat through the Zakat wallet to unlock it." });
  const got = goods.filter((g) => g.memoTx);
  const gq = got.reduce((s, g) => s + g.qty, 0);
  out.push({ key: "goods", icon: "goods", ...GOODS_BADGE, owned: got.length > 0, total: gq, unit: "items", level: got.length ? "Bronze" : undefined, progress: got.length ? 1 : 0, proof: got[0]?.memoTx, hint: "Send goods a campaign needs; the badge unlocks when the charity signs the receipt." });
  return out;
}

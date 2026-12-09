// In-kind giving (ayni bağış): shared types and item helpers for browser and server.
import prices from "./prices.json";

export type Need = { campaign: number; item: string; target: number; received: number };
export type ShipStatus = "pledged" | "shipped" | "received";
export type Shipment = {
  code: string;
  guest: string;
  campaign: number;
  item: string;
  qty: number;
  status: ShipStatus;
  createdAt: number;
  tracking?: string;
  shippedAt?: number;
  receivedQty?: number;
  condition?: "ok" | "damaged";
  receivedAt?: number;
  /** Proof: a memo transaction written when the depot confirms receipt. */
  memoTx?: string;
  /** Units over the need when it arrived. */
  surplus?: number;
  /** Surplus moved on to another campaign. */
  redirect?: { to: number; qty: number; at: number; memoTx?: string };
  /** Auditor notes at pledge and at receipt. */
  notes: string[];
};
export type InkindState = { needs: Need[]; shipments: Shipment[] };

/** Shipments the guest is not allowed to see in full (other donors) come without the guest id. */
export type PublicShipment = Omit<Shipment, "guest"> & { mine?: boolean };

export const ITEMS = prices.items;
export const itemTr = (name: string) => ITEMS.find((p) => p.name === name)?.tr ?? name;
/** Rough market value in test dollars (mid of the fair range). */
export const itemValue = (name: string, qty: number) => {
  const p = ITEMS.find((x) => x.name === name);
  return p ? ((p.min + p.max) / 2) * qty : 0;
};

/** Units still needed, counting what is already on the way. */
export function remaining(s: { needs: Need[]; shipments: { campaign: number; item: string; qty: number; status: ShipStatus }[] }, campaign: number, item: string) {
  const n = s.needs.find((x) => x.campaign === campaign && x.item === item);
  if (!n) return 0;
  const onTheWay = s.shipments.filter((x) => x.campaign === campaign && x.item === item && x.status !== "received").reduce((a, x) => a + x.qty, 0);
  return Math.max(0, n.target - n.received - onTheWay);
}

export const STATUS_TR: Record<ShipStatus, string> = { pledged: "Söz verildi", shipped: "Kargoda", received: "Teslim alındı" };

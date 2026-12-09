"use client";
// Home card: what this donor has given so far. No wallet, no balance, no
// network: just the gifts and a way to follow them.
import Link from "next/link";
import { usd } from "@/lib/chain";
import { useChain } from "@/lib/useChain";
import { useDonor } from "@/lib/useDonor";

export default function WalletCard() {
  const { state } = useChain();
  const { mine } = useDonor();
  const gifts = (state?.donations ?? []).filter((d) => mine.includes(d.donor));
  const total = gifts.reduce((s, d) => s + d.amount, 0);
  const campaigns = new Set(gifts.map((d) => d.campaign)).size;

  return (
    <div className="card pad wallet-card grid" style={{ gap: 14 }}>
      <div className="row between">
        <span style={{ fontWeight: 700 }}>Senin bağışların</span>
        <span className="muted">{gifts.length} makbuz</span>
      </div>
      <div>
        <div className="muted" style={{ fontSize: 13 }}>{campaigns ? `${campaigns} kampanyaya` : "Henüz bağış yok"}</div>
        <div style={{ fontSize: 32, fontWeight: 800, letterSpacing: "-0.02em" }}>{state ? usd(total) : "—"}</div>
      </div>
      {gifts.length ? (
        <Link href="/impact" className="btn white">Paran nereye gitti? →</Link>
      ) : (
        <a href="#campaigns" className="btn white">İlk bağışını yap →</a>
      )}
      <div className="muted" style={{ fontSize: 12 }}>
        Kayıt olmadan bağış yapabilirsin. Her bağış için numaralı bir makbuz alırsın ve paranın hangi faturaya harcandığını görebilirsin.
      </div>
    </div>
  );
}

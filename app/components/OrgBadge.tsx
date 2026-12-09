"use client";
// "Verified organization" badge: licence number, and links to the two signed Stellar records.
import Link from "next/link";
import { expert } from "@/lib/stellar";
import { useOrgs } from "@/lib/useOrgs";

export function OrgBadge({ name, light = false }: { name: string; light?: boolean }) {
  const data = useOrgs();
  if (!data) return null;
  const o = data.orgs[name];
  const color = light ? "#ddd3ff" : undefined;
  if (o?.status === "verified")
    return (
      <span className="org-badge ok" style={{ color }}>
        ✓ Verified organization · licence {o.licenseNo}
        {o.verifyTx && <> · <a className="x" href={expert("tx", o.verifyTx)} target="_blank" rel="noreferrer" style={{ color }}>signed approval</a></>}
      </span>
    );
  return (
    <span className="org-badge warn" style={{ color }}>
      {o?.status === "pending" ? "⏳ Verification pending" : "⚠ Not verified yet"} · donations open after approval · <Link className="x" href="/org" style={{ color }}>for charities</Link>
    </span>
  );
}

/** True once the org's approval is known; null while loading. */
export function useVerified(name: string | undefined) {
  const data = useOrgs();
  if (!data || !name) return null;
  return data.orgs[name]?.status === "verified";
}

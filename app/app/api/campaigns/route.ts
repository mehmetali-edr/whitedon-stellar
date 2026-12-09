// Campaigns with their Trustless Work escrow (if deployed), milestones and evidence.
import { NextResponse } from "next/server";
import { CAMPAIGNS, zakatEligible } from "@/lib/catalog";
import { PLANS, ROLES, APPROVALS_TARGET } from "@/lib/milestones";
import { escrowIds, getEscrow, twReady, twError, type EscrowView } from "@/lib/tw";
import { ipfsReady, listEvidence } from "@/lib/evidence";
import { store } from "@/lib/store";

export async function GET() {
  const ids = await escrowIds();
  const evidence = await listEvidence();
  const closed = (await store.get<Record<string, number>>("closed")) ?? {};
  const campaigns = await Promise.all(
    CAMPAIGNS.map(async (m) => {
      const contractId = ids[String(m.id)] ?? null;
      let escrow: EscrowView | null = null;
      let escrowError: string | null = null;
      if (contractId && twReady()) {
        try {
          escrow = await getEscrow(contractId);
        } catch (e) {
          escrowError = twError(e);
        }
      }
      return {
        id: m.id,
        slug: m.slug,
        zakatEligible: zakatEligible(m),
        plan: PLANS[m.id] ?? [],
        contractId,
        escrow,
        escrowError,
        closedAt: closed[String(m.id)] ?? null,
        evidence: evidence.filter((e) => e.campaign === m.id),
      };
    })
  );
  return NextResponse.json({ campaigns, roles: ROLES, approvalsTarget: APPROVALS_TARGET, twReady: twReady(), ipfsReady: ipfsReady(), storage: store.kind });
}

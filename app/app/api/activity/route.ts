// Recent WhiteDon activity read from Stellar itself (see lib/chainActivity.ts).
import { chainActivity } from "@/lib/chainActivity";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json({ events: await chainActivity(40) });
  } catch (e) {
    return Response.json({ events: [], error: (e as Error).message }, { status: 200 });
  }
}

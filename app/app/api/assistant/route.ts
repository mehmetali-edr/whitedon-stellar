// Donation assistant: suggests a split or answers a short question. It never signs anything;
// the donor signs each escrow deposit in their own wallet (see components/DonationAssistant.tsx).
import { assist } from "@/lib/assistant";
import { limited } from "@/lib/ratelimit";

export async function POST(req: Request) {
  const slow = limited(req, "assistant", 12, 60);
  if (slow) return slow;
  const { text } = (await req.json().catch(() => ({}))) as { text?: unknown };
  if (typeof text !== "string" || !text.trim()) return Response.json({ error: "Tell me what you would like to support." }, { status: 400 });
  return Response.json(await assist(text.trim().slice(0, 500)));
}

// Gold and silver prices per gram for the zakat calculator (Reflector FX oracle on Stellar).
import { goldPrice, silverPrice } from "@/lib/stellarServer";

export async function GET() {
  const [gold, silver] = await Promise.all([goldPrice(), silverPrice()]);
  return Response.json({ gold, silver });
}

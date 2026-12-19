// Optional Google Gemini call (free tier). Returns null on any problem (no key, 429, timeout,
// bad JSON) so the caller falls back to the rule engine and the flow never breaks.
import "server-only";

// Tried in order: free-tier models are often busy (429/503) or retired (404).
// The lite model is usually free when the main one is busy, so it comes second.
const MODELS = [...new Set([process.env.GEMINI_MODEL, "gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-flash-latest"].filter(Boolean) as string[])];
/** One slow model may not eat the whole budget: each try gets at most this long. */
const PER_MODEL_MS = 6_000;

export const hasGemini = () => !!process.env.GEMINI_API_KEY;

type Part = { text: string } | { inline_data: { mime_type: string; data: string } };

/** Ask Gemini for JSON. `check` validates the shape; returns { data, model } or null. */
export async function geminiJson<T>(system: string, parts: Part[], check: (x: unknown) => T | null, budgetMs = 15_000): Promise<{ data: T; model: string } | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
  });
  const deadline = Date.now() + budgetMs;
  for (const model of MODELS) {
    const left = deadline - Date.now();
    if (left < 1_500) break;
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body,
        signal: AbortSignal.timeout(Math.min(left, PER_MODEL_MS)),
      });
      if (!res.ok) {
        console.warn("[gemini]", model, res.status);
        if ([404, 429, 500, 503].includes(res.status)) continue;
        return null;
      }
      const j = await res.json();
      const text: string = j?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
      const data = check(JSON.parse(text.replace(/^```json\s*|```$/g, "")));
      if (data) return { data, model };
      console.warn("[gemini]", model, "returned JSON of the wrong shape");
    } catch (e) {
      console.warn("[gemini]", model, "unavailable:", (e as Error).message);
    }
  }
  return null;
}

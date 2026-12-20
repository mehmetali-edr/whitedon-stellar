// Header search: campaigns by title, place, organisation, category and common words in
// English, Turkish and Arabic, plus a few pages. Enter opens the best match.
import { CAMPAIGNS, CATEGORIES } from "./catalog";

export type Hit = { href: string; title: string; sub: string; score: number };

/** Extra words per campaign slug (lower case, accents removed). */
const WORDS: Record<string, string[]> = {
  "earthquake-relief": ["earthquake", "quake", "disaster", "emergency", "tent", "blanket", "deprem", "afet", "acil", "cadir", "battaniye", "yardim", "زلزال", "كارثة", "اغاثة", "طوارئ"],
  "village-library": ["library", "book", "books", "school", "education", "kids", "children", "kutuphane", "kitap", "okul", "egitim", "cocuk", "مكتبة", "كتب", "مدرسة", "تعليم", "اطفال"],
  "mosque-roof": ["mosque", "roof", "masjid", "cami", "camii", "mescit", "cati", "مسجد", "سقف", "جامع"],
  "animal-shelter": ["animal", "animals", "dog", "dogs", "cat", "cats", "shelter", "pet", "hayvan", "kopek", "kedi", "barinak", "sokak", "حيوان", "حيوانات", "كلاب", "قطط", "ملجأ"],
  "wildfire-saplings": ["tree", "trees", "sapling", "forest", "fire", "wildfire", "plant", "agac", "fidan", "orman", "yangin", "شجرة", "اشجار", "غابة", "حريق"],
  "engineering-scholarships": ["scholarship", "student", "students", "university", "engineering", "burs", "ogrenci", "universite", "muhendis", "منحة", "طلاب", "جامعة", "هندسة"],
};
const PAGES: { href: string; title: string; words: string[] }[] = [
  { href: "/zakat", title: "Zakat calculator", words: ["zakat", "zekat", "zakah", "nisab", "nisap", "زكاة", "نصاب"] },
  { href: "/zakat/wallet", title: "Zakat wallet", words: ["hawl", "havl", "wallet", "cuzdan", "حول", "محفظة"] },
  { href: "/goods", title: "Give goods", words: ["goods", "in-kind", "donate items", "parcel", "esya", "mal", "ayni", "koli", "تبرع عيني", "طرد"] },
  { href: "/impact", title: "My donations", words: ["my donations", "receipt", "bagislarim", "makbuz", "تبرعاتي", "ايصال"] },
  { href: "/ledger", title: "Open ledger", words: ["ledger", "transaction", "tx", "defter", "islem", "سجل", "معاملة"] },
  { href: "/prices", title: "Price index", words: ["price", "prices", "fiyat", "اسعار", "سعر"] },
  { href: "/badges", title: "Badges", words: ["badge", "badges", "rozet", "شارة"] },
  { href: "/sandbox", title: "Role sandbox", words: ["sandbox", "demo", "try", "dene", "تجربة"] },
];

export const fold = (s: string) =>
  s.toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").replace(/[\u064B-\u065F\u0670]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").trim();

function score(q: string[], hay: string[]) {
  let s = 0;
  for (const t of q) {
    if (t.length < 2) continue;
    let best = 0;
    for (const h of hay) {
      if (h === t) best = Math.max(best, 3);
      else if (h.startsWith(t) || (t.length >= 4 && t.startsWith(h) && h.length >= 4)) best = Math.max(best, 2);
      else if (t.length >= 3 && h.includes(t)) best = Math.max(best, 1);
    }
    s += best;
  }
  return s;
}

export function search(query: string): Hit[] {
  const q = fold(query).split(/[\s,.;:!?/-]+/).filter(Boolean).map((t) => t.replace(/(lari|leri|lar|ler|si|su|i|u)$/, (m: string, off: number) => (off >= 4 ? "" : m)));
  if (!q.length) return [];
  const ignore = new Set(["bagis", "bagisi", "donation", "donate", "for", "the", "a", "icin", "yardim", "تبرع", "to"]);
  const qs = q.filter((t) => !ignore.has(t));
  const terms = qs.length ? qs : q;
  const hits: Hit[] = [];
  for (const c of CAMPAIGNS) {
    const hay = [c.title, c.location, c.org, c.blurb, CATEGORIES[c.category]?.label ?? "", ...(WORDS[c.slug] ?? [])].flatMap((x) => fold(x).split(/[\s,.;:()&/-]+/)).filter(Boolean);
    const s = score(terms, hay) + (c.urgent ? 0.1 : 0);
    if (s >= 1) hits.push({ href: `/campaign/${c.slug}`, title: c.title, sub: `${c.location} · ${CATEGORIES[c.category]?.label ?? ""}`, score: s });
  }
  for (const p of PAGES) {
    const hay = [p.title, ...p.words].flatMap((x) => fold(x).split(/\s+/));
    const s = score(terms, hay);
    if (s >= 2) hits.push({ href: p.href, title: p.title, sub: "Page", score: s - 0.5 });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 6);
}

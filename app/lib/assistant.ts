// Donation assistant: turns one sentence ("I have $200, I want to help kids and the quake") into a
// suggested split across campaigns, or answers a short question about how WhiteDon works.
// It only suggests. Each gift is a Trustless Work escrow deposit the donor signs in their own
// wallet; the server never signs for them. Gemini when a key is set, otherwise fixed rules, and
// the reply says which one ran.
import "server-only";
import { CAMPAIGNS, CATEGORIES, metaById, zakatEligible } from "./catalog";
import { escrowIds, getEscrow, twReady } from "./tw";
import { geminiJson, hasGemini } from "./gemini";

export type Allocation = { campaignId: number; amount: number; reason: string };
export type AssistantReply = {
  reply: string;
  allocations: Allocation[];
  budget: number;
  zakat: boolean;
  mode: "gemini" | "rules";
  model?: string;
  /** AI is set up but did not answer in time (busy or slow), so the rules answered. */
  busy?: boolean;
  /** The donor's language, guessed from the message. */
  lang?: Lang;
};

export type Lang = "en" | "tr" | "ar";
/** A light guess of the donor's language: Arabic script, Turkish letters or common Turkish words, else English. */
export function detectLang(t: string): Lang {
  if (/[\u0600-\u06FF]/.test(t)) return "ar";
  if (/[çğışöüÇĞİŞÖÜ]/.test(t) || /\b(ne|nasil|nedir|neden|nereye|kim|mi|mı|mu|mü|ve|bir|için|icin|bagis|yardim|zekat|deprem|param|var|istiyorum|lira|kac|hangi|bu|şu)\b/i.test(t)) return "tr";
  return "en";
}

const usd = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

const KEYWORDS: [RegExp, number][] = [
  [/quake|earthquake|disaster|flood|emergency|relief|homeless|tent|refugee|deprem|afet|çadır|زلزال|كارثة|إغاثة|اغاثة|طوارئ/i, 0],
  [/librar|book|educat|school|kid|child|read|kütüphane|kitap|okul|çocuk|مكتبة|كتب|مدرسة|تعليم|أطفال|اطفال/i, 1],
  [/mosque|masjid|prayer|roof|cami|mescit|مسجد|جامع/i, 2],
  [/animal|dog|cat|pet|shelter|paw|hayvan|kedi|köpek|حيوان|كلاب|قطط/i, 3],
  [/tree|forest|sapling|climate|wildfire|green|plant|ağaç|fidan|orman|شجر|أشجار|غابة/i, 4],
  [/scholar|student|university|stipend|engineer|burs|öğrenci|منحة|طلاب|جامعة/i, 5],
];

type Progress = Record<number, { raised: number; contractId: string | null; closed?: boolean }>;

async function progress(): Promise<Progress> {
  const ids = await escrowIds().catch(() => ({} as Record<string, string>));
  const out: Progress = {};
  await Promise.all(
    CAMPAIGNS.map(async (m) => {
      const contractId = ids[String(m.id)] ?? null;
      let raised = 0;
      if (contractId && twReady()) raised = await getEscrow(contractId, 60_000).then((e) => e.deposited).catch(() => 0);
      out[m.id] = { raised, contractId };
    })
  );
  return out;
}

const need = (p: Progress, id: number) => Math.max(0, metaById(id)!.goalUsd - (p[id]?.raised ?? 0));

function parseBudget(text: string) {
  const m = text.replace(/,/g, "").match(/\$\s?(\d+(?:\.\d+)?)(k\b)?|(\d+(?:\.\d+)?)\s?(k\b|\$|usd|usdc|dollars?|bucks|dolar|doları|دولار)/i);
  if (!m) return null;
  let v = Number(m[1] ?? m[3]);
  if ((m[2] ?? m[4])?.toLowerCase() === "k") v *= 1000;
  return v > 0 ? v : null;
}

const isZakat = (t: string) => /zakat|zakah|zekat|zekât/i.test(t);
const isQuestion = (t: string) =>
  (/[?؟]\s*$|^(what|how|why|who|when|where|is|are|can|does|do|should|ne|neden|nasıl|nasil|kim|nereye|hangi|ما|ماذا|كيف|هل|لماذا|من|أين|متى)\b/i.test(t.trim()) || /\s(mı|mi|mu|mü)\b/i.test(t)) && !parseBudget(t);

// Short answers for the common questions, used when Gemini is off or busy.
const FAQ: [RegExp, Record<Lang, string>][] = [
  [/zakat|zakah|zekat|زكاة|زكاه/i, {
    en: "Zakat is paid through the Zakat wallet: you pick your madhhab, confirm your intention (niyyah), and the zakat contract on Stellar sends it into escrows of zakat-eligible campaigns only (emergency relief and student support here). Mosques, libraries, animals and trees take sadaqah, not zakat.",
    tr: "Zekât, Zekât cüzdanından ödenir: mezhebini seçersin, niyetini onaylarsın ve Stellar'daki zekât sözleşmesi parayı yalnızca zekâta uygun kampanyaların emanet hesaplarına gönderir (burada acil yardım ve öğrenci bursu). Cami, kütüphane, hayvanlar ve ağaçlar zekât değil sadaka alır.",
    ar: "تُدفع الزكاة من محفظة الزكاة: تختار مذهبك وتؤكد نيتك، ثم يرسلها عقد الزكاة على ستيلار إلى حسابات الضمان للحملات المستحقة للزكاة فقط (الإغاثة العاجلة ودعم الطلاب هنا). أما المساجد والمكتبات والحيوانات والأشجار فتقبل الصدقة لا الزكاة." }],
  [/escrow|safe|trust|scam|stolen|steal|who (can|holds)|touch|güven|emanet|çalın|dolandır|ضمان|آمن|أمان|ثقة|سرقة/i, {
    en: "Your gift goes into a Trustless Work escrow contract on Stellar, one per campaign. Nobody, WhiteDon included, can move it alone: the charity uploads an invoice and a delivery photo, an independent approver approves, and a separate release signer pays the supplier.",
    tr: "Bağışın Stellar'da her kampanyaya ait bir Trustless Work emanet (escrow) sözleşmesine gider. WhiteDon dahil kimse onu tek başına hareket ettiremez: dernek fatura ve teslim fotoğrafı yükler, bağımsız bir onaylayıcı onaylar, ayrı bir imzacı da tedarikçiye ödemeyi yapar.",
    ar: "يذهب تبرعك إلى عقد ضمان من Trustless Work على ستيلار، عقد لكل حملة. لا يستطيع أحد، ولا حتى WhiteDon، تحريكه وحده: ترفع الجمعية الفاتورة وصورة التسليم، ويوافق مُعتمِد مستقل، ثم يدفع مُوقّع منفصل للمورّد." }],
  [/refund|back|dispute|wrong|fraud|fake|iade|itiraz|sahte|yanlış|استرداد|نزاع|احتيال/i, {
    en: "If something looks wrong, the approver opens a dispute and an independent resolver decides: pay the supplier, refund donors, or split. A closed campaign refunds what is left to donors, pro rata, on chain.",
    tr: "Bir sorun görünürse onaylayıcı itiraz açar, bağımsız bir hakem karar verir: tedarikçiye ödeme, bağışçılara iade ya da bölüşme. Kapanan bir kampanya kalan parayı bağışçılara oranla, zincir üzerinde iade eder.",
    ar: "إذا بدا شيء خاطئًا يفتح المُعتمِد نزاعًا ويقرر حَكَم مستقل: الدفع للمورّد أو إعادة المال للمتبرعين أو التقسيم. والحملة المغلقة تعيد ما تبقى للمتبرعين بالتناسب على السلسلة." }],
  [/invoice|audit|flag|\bai\b|check|fatura|denetim|yapay zeka|kontrol|فاتورة|تدقيق|ذكاء/i, {
    en: "Every invoice is checked before money moves: market price, supplier register, tax number, milestone amount, reused or split invoices. Flags come with reasons; the auditor cannot stop or approve money, people decide.",
    tr: "Para hareket etmeden önce her fatura kontrol edilir: piyasa fiyatı, tedarikçi kaydı, vergi numarası, aşama tutarı, tekrar kullanılan ya da bölünmüş faturalar. İşaretler gerekçesiyle gelir; denetçi parayı durduramaz ya da onaylayamaz, kararı insanlar verir.",
    ar: "تُفحص كل فاتورة قبل تحريك المال: سعر السوق، سجل المورّد، الرقم الضريبي، مبلغ المرحلة، والفواتير المكررة أو المجزأة. تأتي التنبيهات مع أسبابها، والمدقق لا يوقف المال ولا يوافق عليه، القرار للبشر." }],
  [/fee|cost|cut|percent|commission|ücret|komisyon|kesinti|masraf|رسوم|عمولة|تكلفة/i, {
    en: "WhiteDon takes no cut on this testnet demo. You pay only the Stellar network fee, a fraction of a cent, in XLM.",
    tr: "Bu testnet sürümünde WhiteDon hiç kesinti almaz. Yalnızca Stellar ağ ücretini ödersin: bir sentin çok küçük bir kısmı, XLM olarak.",
    ar: "لا يأخذ WhiteDon أي عمولة في هذه النسخة التجريبية. تدفع فقط رسوم شبكة ستيلار، جزءًا صغيرًا من السنت بعملة XLM." }],
  [/wallet|freighter|xbull|connect|usdc|test dollars|testnet|cüzdan|bağla|محفظة|ربط/i, {
    en: "This runs on Stellar testnet with test USDC, so no real money moves. Connect Freighter, xBull or another Stellar wallet on testnet; the 'Try in 60 seconds' page walks you through it.",
    tr: "Bu sürüm Stellar testnet'te test USDC ile çalışır, gerçek para hareket etmez. Freighter, xBull ya da başka bir Stellar cüzdanını testnet'te bağla; 'Try it in 60 seconds' sayfası adım adım gösterir.",
    ar: "يعمل هذا على شبكة ستيلار التجريبية بعملة USDC تجريبية، فلا يتحرك مال حقيقي. اربط محفظة Freighter أو xBull أو غيرها على الشبكة التجريبية، وصفحة 'Try it in 60 seconds' ترشدك خطوة بخطوة." }],
  [/track|see|where|receipt|proof|takip|nereye|makbuz|kanıt|تتبع|إيصال|اثبات|إثبات|أين/i, {
    en: "Each gift has a public trail: open Track with your transaction to see the escrow, the invoice hash, the approvals and the payment to the supplier, each linked to stellar.expert.",
    tr: "Her bağışın açık bir izi vardır: Track sayfasında işlemini aç; emanet hesabını, fatura özetini, onayları ve tedarikçiye ödemeyi gör, her biri stellar.expert bağlantılı.",
    ar: "لكل تبرع أثر علني: افتح صفحة التتبع بمعاملتك لترى حساب الضمان وبصمة الفاتورة والموافقات والدفع للمورّد، وكلها مرتبطة بـ stellar.expert." }],
];
const HELP: Record<Lang, string> = {
  en: "I can split a gift across campaigns (try \"$100 for kids and the quake\") or answer questions about escrow, zakat, invoices, refunds and fees.",
  tr: "Bir bağışı kampanyalara bölebilirim (örneğin \"çocuklar ve deprem için 100$\") ya da emanet hesabı, zekât, faturalar, iadeler ve ücretlerle ilgili sorulara cevap verebilirim.",
  ar: "يمكنني تقسيم تبرعك على الحملات (جرّب \"100$ للأطفال والزلزال\") أو الإجابة عن أسئلة حول الضمان والزكاة والفواتير والاسترداد والرسوم.",
};

function ruleAnswer(text: string): AssistantReply {
  const hit = FAQ.find(([re]) => re.test(text));
  const lang = detectLang(text);
  return {
    lang,
    reply: hit ? hit[1][lang] : HELP[lang],
    allocations: [],
    budget: 0,
    zakat: false,
    mode: "rules",
  };
}

export function rulePlan(text: string, p: Progress): AssistantReply {
  const zakat = isZakat(text);
  const lang = detectLang(text);
  const budget = Math.round(Math.min(10_000, parseBudget(text) ?? 50));
  const pool = CAMPAIGNS.filter((m) => p[m.id]?.contractId && need(p, m.id) > 0 && (!zakat || zakatEligible(m)));
  const cats = KEYWORDS.filter(([re]) => re.test(text)).map(([, c]) => c);
  let ids = pool.filter((m) => cats.includes(m.category)).map((m) => m.id);
  if (!ids.length || /most need|urgent|wherever|anywhere|best|acil|en çok|ihtiyaç|عاجل|الأكثر/i.test(text)) {
    const urgent = pool.filter((m) => m.urgent).map((m) => m.id);
    const gaps = pool.filter((m) => !m.urgent).sort((a, b) => need(p, b.id) / b.goalUsd - need(p, a.id) / a.goalUsd).slice(0, 2).map((m) => m.id);
    ids = [...new Set([...ids, ...urgent, ...gaps])];
  }
  ids = ids.slice(0, 4);
  const weights = ids.map((id) => (metaById(id)!.urgent ? 1.5 : 1));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  let left = budget;
  const allocations = ids.map((id, i) => {
    const amount = i === ids.length - 1 ? left : Math.floor((budget * weights[i]) / total);
    left -= amount;
    const m = metaById(id)!;
    return {
      campaignId: id,
      amount,
      reason: lang === "tr"
        ? m.urgent ? `Acil: ${m.location} için hâlâ ${usd(need(p, id))} gerekiyor.` : `${m.title}: hedefe ${usd(need(p, id))} kaldı.`
        : lang === "ar"
          ? m.urgent ? `عاجل: ما زال مطلوبًا ${usd(need(p, id))} في ${m.location}.` : `${m.title}: بقي ${usd(need(p, id))} لبلوغ الهدف.`
          : m.urgent ? `Urgent: ${usd(need(p, id))} still needed in ${m.location}.` : `${CATEGORIES[m.category].label}: ${usd(need(p, id))} left to reach the goal.`,
    };
  });
  return {
    lang,
    reply: zakat
      ? { en: "For zakat I picked only zakat-eligible campaigns. Pay it through the Zakat wallet so your madhhab and niyyah are recorded on chain.",
          tr: "Zekât için yalnızca zekâta uygun kampanyaları seçtim. Mezhebin ve niyetin zincire kaydedilsin diye Zekât cüzdanından öde.",
          ar: "للزكاة اخترت الحملات المستحقة للزكاة فقط. ادفعها من محفظة الزكاة ليُسجَّل مذهبك ونيتك على السلسلة." }[lang]
      : { en: `Here is a split of ${usd(budget)} across ${allocations.length} campaign${allocations.length === 1 ? "" : "s"}. Change any amount, then sign each gift in your own wallet.`,
          tr: `${usd(budget)} tutarını ${allocations.length} kampanyaya böldüm. İstediğin tutarı değiştir, sonra her bağışı kendi cüzdanında imzala.`,
          ar: `هذا تقسيم ${usd(budget)} على ${allocations.length} حملة. غيّر أي مبلغ، ثم وقّع كل تبرع في محفظتك.` }[lang],
    allocations,
    budget,
    zakat,
    mode: "rules",
  };
}

const SYSTEM = `You are WhiteDon's donation assistant on Stellar testnet (test USDC, no real money).
WhiteDon: each campaign has a Trustless Work escrow; a supplier is paid only after the charity uploads an invoice and delivery photo, an independent approver approves and a separate release signer releases. An auditor flags invoices with reasons but cannot move money. Disputes go to an independent resolver. Zakat goes through a zakat contract (madhhab + niyyah) and only to zakat-eligible campaigns.
If the donor wants to give, return allocations: only campaign ids from the list, whole dollars, at least $5 each, sum never above the budget (default $50 if none stated), at most 4 campaigns; prefer urgent ones and those far from their goal when the wish is broad. For zakat use only campaigns marked ZAKAT-OK. Each reason is one short line with a number.
If the donor asks a question, answer in at most 3 sentences in "reply" and return no allocations.
Write "reply" and every "reason" in the donor's own language (the language of their message: Turkish if they write Turkish, Arabic if Arabic, and so on; English otherwise). Warm, concrete, plain words. No religious rulings, legal, tax or investment advice. Never invent campaigns or numbers.
Return JSON: {"reply": string, "budget_usd": number, "allocations": [{"campaign_id": number, "amount_usd": number, "reason": string}]}`;

type Raw = { reply: string; budget_usd: number; allocations: { campaign_id: number; amount_usd: number; reason: string }[] };
const check = (x: unknown): Raw | null => {
  const r = x as Raw;
  if (!r || typeof r.reply !== "string" || !Array.isArray(r.allocations)) return null;
  if (r.allocations.some((a) => typeof a?.campaign_id !== "number" || typeof a?.amount_usd !== "number" || typeof a?.reason !== "string")) return null;
  return r;
};

export async function assist(text: string): Promise<AssistantReply> {
  const p = await progress();
  const fallback = isQuestion(text) ? ruleAnswer(text) : rulePlan(text, p);
  if (!hasGemini()) return fallback;
  const zakat = isZakat(text);
  const list = CAMPAIGNS.filter((m) => p[m.id]?.contractId)
    .map((m) => `- id ${m.id}: ${m.title} (${CATEGORIES[m.category].label}, ${m.location}${m.urgent ? ", URGENT" : ""}${zakatEligible(m) ? ", ZAKAT-OK" : ""}) raised ${usd(p[m.id].raised)} of ${usd(m.goalUsd)}`)
    .join("\n");
  const r = await geminiJson(SYSTEM, [{ text: `Donor language (guess): ${({ en: "English", tr: "Turkish", ar: "Arabic" } as const)[detectLang(text)]}\nCampaigns:\n${list}\n\nDonor says: "${text.slice(0, 500)}"` }], check, 12_000).catch(() => null);
  if (!r) return { ...fallback, busy: true };
  const budget = Math.min(10_000, r.data.budget_usd > 0 ? r.data.budget_usd : 50);
  const allocations = r.data.allocations
    .filter((a) => p[a.campaign_id]?.contractId && a.amount_usd >= 1 && (!zakat || zakatEligible(metaById(a.campaign_id)!)))
    .slice(0, 4)
    .map((a) => ({ campaignId: a.campaign_id, amount: Math.round(a.amount_usd), reason: a.reason.slice(0, 200) }));
  if (allocations.reduce((s, a) => s + a.amount, 0) > budget + 1) return fallback;
  if (!allocations.length && !isQuestion(text) && fallback.allocations.length) return { ...fallback, reply: r.data.reply.slice(0, 600) || fallback.reply };
  return { reply: r.data.reply.slice(0, 600), allocations, budget, zakat, mode: "gemini", model: r.model, lang: detectLang(text) };
}

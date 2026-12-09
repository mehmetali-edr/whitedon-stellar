// Off-chain presentation data for campaigns. Money, goals, signers and
// invoices all live on chain; this file only adds photos and copy.
// Photos: Unsplash (free license, https://unsplash.com/license).

export const CATEGORIES = [
  { key: "disaster", label: "Afet yardımı", icon: "⚡" },
  { key: "education", label: "Kütüphane ve eğitim", icon: "📚" },
  { key: "mosque", label: "Cami", icon: "🕌" },
  { key: "animals", label: "Hayvanlar", icon: "🐾" },
  { key: "trees", label: "Ağaçlandırma", icon: "🌱" },
  { key: "scholarship", label: "Burs", icon: "🎓" },
] as const;

const u = (id: string, w = 1200) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;

export const HERO_PHOTO = u("photo-1650638727175-347f9f3a83c8", 1800);
/** Tent camp at dusk feel; warm grading is added in CSS. */
/** Lake at sunset with branch silhouettes: background of the faith stage. */
export const SUNSET_PHOTO = u("photo-1495616811223-4d98c6e9c869", 2000);
export const CINE_PHOTO = u("photo-1724349620843-99aba60eab8d", 2000);

export type CampaignMeta = {
  id: number;
  slug: string;
  title: string;
  category: number;
  urgent: boolean;
  goalUsd: number;
  location: string;
  org: string;
  blurb: string;
  photo: string;
  /** Rough map position on the "Trace your donations" band, 0-100. */
  pin: { x: number; y: number };
  /** Original Turkish text when the organiser wrote it in Turkish (the site shows English). */
  tr?: { title: string; org: string; blurb: string };
};

export const CAMPAIGNS: CampaignMeta[] = [
  {
    id: 1,
    slug: "earthquake-relief",
    title: "Deprem acil yardım",
    category: 0,
    urgent: true,
    goalUsd: 50000,
    location: "Malatya, Türkiye",
    org: "Anadolu Yardım Ağı",
    blurb: "6,1'lik artçı depremde evini kaybeden ailelere çadır, battaniye, sıcak yemek ve hijyen seti.",
    photo: u("photo-1660479644038-cceebdaa6bdf"),
    pin: { x: 62, y: 44 },
  },
  {
    id: 2,
    slug: "village-library",
    title: "300 köy çocuğu için kütüphane",
    category: 1,
    urgent: false,
    goalUsd: 12000,
    location: "Kars, Türkiye",
    org: "Açık Raflar Vakfı",
    blurb: "Hiç kütüphanesi olmamış bir okula raflar, 2.500 kitap ve bir okuma köşesi.",
    photo: u("photo-1481627834876-b7833e8f5570"),
    pin: { x: 78, y: 30 },
  },
  {
    id: 3,
    slug: "mosque-roof",
    title: "Mahalle camisinin çatı onarımı",
    category: 2,
    urgent: false,
    goalUsd: 18000,
    location: "Konya, Türkiye",
    org: "Mevlana Mahallesi Derneği",
    blurb: "1960'lardan kalma çatı her kış akıtıyor. 900 ailenin kullandığı camiye yeni yalıtım, kiremit ve oluk.",
    photo: u("photo-1688236032467-ce8c1f6c28d6"),
    pin: { x: 44, y: 58 },
  },
  {
    id: 4,
    slug: "animal-shelter",
    title: "Sokak hayvanlarına kış barınağı",
    category: 3,
    urgent: false,
    goalUsd: 8000,
    location: "Ankara, Türkiye",
    org: "Ankara Patileri",
    blurb: "İlk kar yağmadan 120 kedi ve köpeğe yalıtımlı kulübe, mama ve veteriner bakımı.",
    photo: u("photo-1542715234-bd0adb4249b7"),
    pin: { x: 46, y: 40 },
  },
  {
    id: 5,
    slug: "wildfire-saplings",
    title: "Yangın sonrası 10.000 fidan",
    category: 4,
    urgent: false,
    goalUsd: 15000,
    location: "Muğla, Türkiye",
    org: "Yeşil Kıyı Kolektifi",
    blurb: "Yanan yamaçlara gönüllülerin diktiği, üç yıl boyunca takip edilen yerli çam ve meşe fidanları.",
    photo: u("photo-1590682680695-43b964a3ae17"),
    pin: { x: 22, y: 66 },
  },
  {
    id: 6,
    slug: "engineering-scholarships",
    title: "40 mühendislik öğrencisine burs",
    category: 5,
    urgent: false,
    goalUsd: 24000,
    location: "Diyarbakır, Türkiye",
    org: "Geleceği Kuranlar Fonu",
    blurb: "Depremden etkilenen ilçelerden ailesinin ilk üniversitelisi olan öğrencilere aylık burs.",
    photo: u("photo-1639765766830-d829d2fe4219"),
    pin: { x: 70, y: 56 },
  },
];

/** Adds campaigns opened by the campaign agent (runs on server and client). */
export function registerCampaigns(extra: CampaignMeta[]) {
  // whitedonmod is Turkish: prefer the organiser's Turkish words when stored.
  for (const m of extra) if (!CAMPAIGNS.some((c) => c.id === m.id)) CAMPAIGNS.push(m.tr ? { ...m, ...m.tr } : m);
  // drop agent campaigns that were removed (e.g. demo reset)
  for (let i = CAMPAIGNS.length - 1; i >= 0; i--)
    if (CAMPAIGNS[i].id > 6 && !extra.some((m) => m.id === CAMPAIGNS[i].id)) CAMPAIGNS.splice(i, 1);
}

/** Default photo per category, for agent-created campaigns. */
export const CATEGORY_PHOTO = [
  u("photo-1724349620843-99aba60eab8d"),
  u("photo-1481627834876-b7833e8f5570"),
  u("photo-1688236032467-ce8c1f6c28d6"),
  u("photo-1542715234-bd0adb4249b7"),
  u("photo-1590682680695-43b964a3ae17"),
  u("photo-1639765766830-d829d2fe4219"),
];

export const BADGES = [
  { name: "Yardım Eli", tint: "#ff6b81" },
  { name: "Temel Taşı", tint: "#4f8cff" },
  { name: "Hayır Ortağı", tint: "#12a37a" },
  { name: "Pati Dostu", tint: "#f2994a" },
  { name: "Fidan", tint: "#27ae60" },
  { name: "Geleceği Kuran", tint: "#8b5cf6" },
];
export const LEVELS = [
  { name: "Bronz", min: 0 },
  { name: "Gümüş", min: 100 },
  { name: "Altın", min: 500 },
];
export const levelFor = (total: number) => [...LEVELS].reverse().find((l) => total >= l.min)!;

export const metaById = (id: number) => CAMPAIGNS.find((c) => c.id === id);
export const metaBySlug = (slug: string) => CAMPAIGNS.find((c) => c.slug === slug);

/** Human names for the demo signer keys (index = position in Campaign.signers). */
export const SIGNER_ROLES = ["Saha koordinatörü", "Bağımsız mali müşavir", "Mahalle temsilcisi"];

/**
 * Zakat may go only to the eight groups in Tevbe 9:60 (the poor, the needy, debtors…).
 * Building a mosque, library or school, animal shelters and trees are good causes but
 * sadaqah, not zakat. A campaign can override with an explicit `zakatEligible`.
 */
export const ZAKAT_CATEGORIES = [0, 5];
export const zakatEligible = (m: CampaignMeta & { zakatEligible?: boolean }) =>
  m.zakatEligible ?? ZAKAT_CATEGORIES.includes(m.category);

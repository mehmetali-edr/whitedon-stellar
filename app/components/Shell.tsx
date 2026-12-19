"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Aurora, Manifesto } from "./Motion";
import {
  IconMoonStar, IconHeart, IconHome, IconLedger, IconMoon, IconSearch, IconShield, IconSun, LogoMark,
  IconWallet, IconPen, IconPlay, IconMedal, IconSpark, IconBox, IconDepot, IconRoute, IconFileCheck, IconBuilding, IconCart,
} from "./Icons";
import { useSession } from "@/lib/useSession";
import DonationAssistant from "./DonationAssistant";
import { StampHost } from "./Stamp";
import HeaderWallet from "./HeaderWallet";

// The sidebar keeps a few main entries (Zakat and the zakat wallet stay two entries of their own).
// Pages that belong together share one entry and get a tab strip at the top (SECTIONS); everything
// for charities, signers and suppliers sits in one group that stays closed unless you are on one of
// its pages. Every old URL still works.
type Item = { href: string; label: string; icon: (p: { size?: number }) => ReactNode; match?: string[]; exact?: string[]; tab?: string };
const MAIN: Item[] = [
  { href: "/", label: "Home", icon: IconHome, tab: "Home" },
  { href: "/#campaigns", label: "Campaigns", icon: IconHeart, match: ["/campaign", "/give"] },
  { href: "/zakat", label: "Zakat", icon: IconMoonStar, exact: ["/zakat", "/faith"], match: ["/zakat/calculator"], tab: "Zakat" },
  { href: "/zakat/wallet", label: "Zakat wallet", icon: IconWallet, match: ["/zakat/wallet"] },
  { href: "/goods", label: "Give goods", icon: IconBox, match: ["/goods"] },
  { href: "/impact", label: "My giving", icon: IconMedal, match: ["/impact", "/track", "/badges"], tab: "Mine" },
  { href: "/ledger", label: "Transparency", icon: IconLedger, match: ["/ledger", "/verify", "/prices"], tab: "Ledger" },
];
const PRO: Item[] = [
  { href: "/org", label: "Charity panel", icon: IconBuilding, match: ["/org"] },
  { href: "/orders", label: "Purchase orders", icon: IconCart, match: ["/orders", "/supplier"] },
  { href: "/review", label: "Invoice review", icon: IconShield, match: ["/review"] },
  { href: "/signers", label: "Approvals", icon: IconPen, match: ["/signers"] },
  { href: "/depot", label: "Depot", icon: IconDepot, match: ["/depot"] },
  { href: "/start", label: "Start a campaign", icon: IconSpark, match: ["/start"] },
  { href: "/sandbox", label: "Role sandbox", icon: IconPlay, match: ["/sandbox"] },
];
/** Tab strips shown above pages that share a sidebar entry. */
const SECTIONS: { tabs: { href: string; label: string; icon: Item["icon"] }[] }[] = [
  { tabs: [{ href: "/impact", label: "My donations", icon: IconWallet }, { href: "/track", label: "Track a donation", icon: IconRoute }, { href: "/badges", label: "Badges", icon: IconMedal }] },
  { tabs: [{ href: "/ledger", label: "Open ledger", icon: IconLedger }, { href: "/prices", label: "Price index", icon: IconCart }, { href: "/verify", label: "Verified charities", icon: IconFileCheck }] },
];
const under = (path: string, p: string) => path === p || path.startsWith(p + "/");
const isOn = (path: string, it: Item) =>
  it.href === "/" ? path === "/" : (it.exact ?? []).includes(path) || (it.match ?? (it.exact ? [] : [it.href])).some((p) => under(path, p));

export default function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => {
    const t = (localStorage.getItem("whitedon-theme") as "light" | "dark") || "light";
    setTheme(t);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const toggle = () => {
    const t = theme === "light" ? "dark" : "light";
    localStorage.setItem("whitedon-theme", t);
    setTheme(t);
  };
  const { anyRole } = useSession();
  const inPro = PRO.some((it) => isOn(path, it));
  const [proOpen, setProOpen] = useState(inPro);
  useEffect(() => {
    if (inPro) setProOpen(true);
  }, [inPro]);
  const section = SECTIONS.find((sec) => sec.tabs.some((t) => under(path, t.href)));

  return (
    <div className="shell">
      <Aurora />
      <aside className="side">
        <Link href="/" className="brand">
          <span className="brand-mark"><LogoMark /></span> WhiteDon
        </Link>
        <Link href="/try" className={`try-cta ${path === "/try" ? "on" : ""}`}>
          <IconPlay /> Try it in 60 seconds
        </Link>
        <nav className="nav">
          {MAIN.map((it) => (
            <Link key={it.href} href={it.href} className={isOn(path, it) ? "on" : ""}>
              <it.icon /> {it.label}
            </Link>
          ))}
          <button type="button" className={`nav-fold ${proOpen ? "open" : ""}`} aria-expanded={proOpen} onClick={() => setProOpen(!proOpen)}>
            <span>{anyRole ? "" : "🔒 "}For charities &amp; signers</span>
            <span className="nav-fold-caret" aria-hidden>▾</span>
          </button>
          {proOpen && (
            <div className="nav-sub">
              {PRO.map((it) => (
                <Link key={it.href} href={it.href} className={isOn(path, it) ? "on" : ""}>
                  <it.icon /> {it.label}
                </Link>
              ))}
            </div>
          )}
        </nav>
        <Manifesto />
      </aside>
      <div className="main">
        <header className="top">
          <Link href="/" className="brand-mobile">
            <span className="brand-mark" style={{ width: 30, height: 30 }}><LogoMark size={17} /></span> WhiteDon
          </Link>
          <label className="search">
            <IconSearch />
            <input placeholder="Search campaigns, receipts or invoices" onKeyDown={(e) => {
              if (e.key === "Enter") location.href = "/ledger?q=" + encodeURIComponent((e.target as HTMLInputElement).value);
            }} />
          </label>
          <div className="top-actions">
            <Link href="/impact" className="chip brand" title="Your gifts and receipts">My donations</Link>
            <HeaderWallet />
            <button className="icon-btn" onClick={toggle} aria-label="Toggle theme">
              {theme === "light" ? <IconMoon /> : <IconSun />}
            </button>
          </div>
        </header>
        {section && (
          <nav className="section-tabs" aria-label="Section">
            {section.tabs.map((t) => (
              <Link key={t.href} href={t.href} className={under(path, t.href) ? "on" : ""}>
                <t.icon size={16} /> {t.label}
              </Link>
            ))}
          </nav>
        )}
        <main className="page" key={path}>{children}</main>
      </div>
      <StampHost />
      {(path === "/" || path.startsWith("/campaign/") || path.startsWith("/zakat")) && <DonationAssistant />}
      <nav className="tabbar">
        {MAIN.filter((n) => n.tab).map((it) => (
          <Link key={it.href} href={it.href} className={isOn(path, it) ? "on" : ""}>
            <it.icon /> {it.tab}
          </Link>
        ))}
        <Link href="/org" className={inPro ? "on" : ""}>
          <IconBuilding /> Charities
        </Link>
      </nav>
    </div>
  );
}

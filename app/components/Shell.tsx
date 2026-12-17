"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Aurora, Manifesto } from "./Motion";
import {
  IconMoonStar, IconHeart, IconHome, IconLedger, IconMoon, IconSearch, IconShield, IconSun, LogoMark,
  IconWallet, IconPen, IconPlay, IconMedal, IconSpark, IconBox,
} from "./Icons";
import DonationAssistant from "./DonationAssistant";
import { StampHost } from "./Stamp";

// `tab` = short label for the mobile tab bar (5 slots).
const NAV = [
  { group: "Give", href: "/", label: "Home", icon: IconHome, tab: "Home" },
  { group: "Give", href: "/try", label: "Try in 60 seconds", icon: IconPlay },
  { group: "Give", href: "/#campaigns", label: "Campaigns", icon: IconHeart },
  { group: "Give", href: "/zakat", label: "Zakat", icon: IconMoonStar, tab: "Zakat" },
  { group: "Give", href: "/zakat/calculator", label: "Zakat calculator", icon: IconLedger },
  { group: "Give", href: "/goods", label: "Give goods", icon: IconHeart },
  { group: "You", href: "/zakat#wallet", label: "Zakat wallet", icon: IconWallet },
  { group: "You", href: "/zakat/calculator#assets", label: "My assets", icon: IconBox },
  { group: "You", href: "/impact", label: "Impact & my gifts", icon: IconWallet, tab: "Impact" },
  { group: "You", href: "/badges", label: "My badges", icon: IconMedal },
  { group: "Trust", href: "/ledger", label: "Open ledger", icon: IconLedger, tab: "Ledger" },
  { group: "Trust", href: "/review", label: "Invoice review", icon: IconShield },
  { group: "Trust", href: "/signers", label: "Approvals", icon: IconPen, tab: "Approve" },
  { group: "Charities", href: "/start", label: "Start a campaign", icon: IconSpark },
  { group: "Charities", href: "/org", label: "Charity panel", icon: IconLedger },
  { group: "Charities", href: "/verify", label: "Verify charities", icon: IconShield },
];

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
  const on = (href: string) =>
    href === "/" ? path === "/" : href === "/zakat" ? path === "/zakat" : href.includes("#") && href !== "/#campaigns" ? false : path.startsWith(href.replace("/#campaigns", "/campaign"));

  return (
    <div className="shell">
      <Aurora />
      <aside className="side">
        <Link href="/" className="brand">
          <span className="brand-mark"><LogoMark /></span> WhiteDon
        </Link>
        <nav className="nav">
          {NAV.map(({ group, href, label, icon: I }, i) => (
            <div key={href}>
              {group !== NAV[i - 1]?.group && <div className="nav-group">{group}</div>}
              <Link href={href} className={on(href) ? "on" : ""}>
                <I /> {label}
              </Link>
            </div>
          ))}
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
            <button className="icon-btn" onClick={toggle} aria-label="Toggle theme">
              {theme === "light" ? <IconMoon /> : <IconSun />}
            </button>
          </div>
        </header>
        <main className="page" key={path}>{children}</main>
      </div>
      <StampHost />
      {(path === "/" || path.startsWith("/campaign/") || path.startsWith("/zakat")) && <DonationAssistant />}
      <nav className="tabbar">
        {NAV.filter((n) => n.tab).map(({ href, tab, icon: I }) => (
          <Link key={href} href={href} className={on(href) ? "on" : ""}>
            <I /> {tab}
          </Link>
        ))}
      </nav>
    </div>
  );
}

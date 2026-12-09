"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import DonationAssistant from "./DonationAssistant";
import { DeliveryToast } from "./Inkind";
import { Aurora, Manifesto } from "./Motion";
import {
  IconMoonStar, IconHeart, IconHome, IconLedger, IconMoon, IconSearch, IconShield, IconSun, LogoMark,
  IconWallet, IconMedal, IconPen, IconSpark, IconPlay, IconBox, IconDepot,
} from "./Icons";

// `tab` = short label for the mobile tab bar (5 slots).
const NAV = [
  { group: "Bağış", href: "/", label: "Ana sayfa", icon: IconHome, tab: "Ana sayfa" },
  { group: "Bağış", href: "/#campaigns", label: "Kampanyalar", icon: IconHeart },
  { group: "Bağış", href: "/esya", label: "Eşya bağışı", icon: IconBox },
  { group: "Bağış", href: "/faith", label: "Zekât ve inançla bağış", icon: IconMoonStar, tab: "Zekât" },
  { group: "Sen", href: "/impact", label: "Bağışlarım", icon: IconWallet, tab: "Bağışlarım" },
  { group: "Sen", href: "/badges", label: "Rozetler", icon: IconMedal, tab: "Rozetler" },
  { group: "Güven", href: "/ledger", label: "Açık kayıt", icon: IconLedger, tab: "Kayıt" },
  { group: "Güven", href: "/review", label: "Fatura denetimi", icon: IconShield },
  { group: "Güven", href: "/signers", label: "Onay paneli", icon: IconPen },
  { group: "Kuruluşlar", href: "/start", label: "Kampanya başlat", icon: IconSpark },
  { group: "Kuruluşlar", href: "/depo", label: "Depo teslim alma", icon: IconDepot },
  { group: "Kuruluşlar", href: "/demo", label: "Demo modu", icon: IconPlay },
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
  const on = (href: string) => (href === "/" ? path === "/" : href === "/faith" ? path.startsWith("/faith") || path.startsWith("/zakat") : path.startsWith(href.replace("/#campaigns", "/campaign")));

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
            <input placeholder="Kampanya, makbuz veya fatura ara" onKeyDown={(e) => {
              if (e.key === "Enter") location.href = "/ledger?q=" + encodeURIComponent((e.target as HTMLInputElement).value);
            }} />
          </label>
          <div className="top-actions">
            <Link href="/impact" className="chip brand" title="Bağışların ve makbuzların">Bağışlarım</Link>
            <button className="icon-btn" onClick={toggle} aria-label="Temayı değiştir">
              {theme === "light" ? <IconMoon /> : <IconSun />}
            </button>
          </div>
        </header>
        <main className="page" key={path}>{children}</main>
      </div>
      <nav className="tabbar">
        {NAV.filter((n) => n.tab).map(({ href, tab, icon: I }) => (
          <Link key={href} href={href} className={on(href) ? "on" : ""}>
            <I /> {tab}
          </Link>
        ))}
      </nav>
      <DonationAssistant />
      <DeliveryToast />
    </div>
  );
}

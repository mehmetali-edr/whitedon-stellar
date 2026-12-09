import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import "./design-v2.css";
import "./design-v3.css";
import "./design-v4.css";
import "./design-perf.css";
import "./design-v5.css";
import "./design-v6.css";
import "./design-demo.css";
import Shell from "@/components/Shell";
import TranslateGuard from "@/components/TranslateGuard";

const sans = Plus_Jakarta_Sans({ variable: "--font-sans", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"] });
const serif = Instrument_Serif({ variable: "--font-serif", subsets: ["latin", "latin-ext"], weight: "400", style: ["normal", "italic"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://whitedon-stellar.vercel.app"),
  title: "WhiteDon · See where your gift goes",
  description: "A Stellar testnet demo: a zakat wallet and Trustless Work escrows that pay suppliers per delivery, with every invoice traceable on chain.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning className={`${sans.variable} ${mono.variable} ${serif.variable}`}>
      <head>
        <TranslateGuard />
      </head>
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}

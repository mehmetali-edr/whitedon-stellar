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
import Providers from "@/components/Providers";
import Shell from "@/components/Shell";
import TranslateGuard from "@/components/TranslateGuard";

const sans = Plus_Jakarta_Sans({ variable: "--font-sans", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"] });
const serif = Instrument_Serif({ variable: "--font-serif", subsets: ["latin", "latin-ext"], weight: "400", style: ["normal", "italic"] });

export const metadata: Metadata = {
  metadataBase: new URL("https://whitedon.vercel.app"),
  title: "WhiteDon · Bağışın nereye gittiğini gör",
  description: "Doğrulanmış kampanyalara bağış yap, her lirayı ödediği faturaya kadar takip et. Çoklu onay, yapay zekâ denetimi, açık kayıt.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" data-theme="light" suppressHydrationWarning className={`${sans.variable} ${mono.variable} ${serif.variable}`}>
      <head>
        <TranslateGuard />
      </head>
      <body>
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}

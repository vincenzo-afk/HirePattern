import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import Nav from "@/components/Nav";
import ClearData from "@/components/ClearData";
import Spotlight from "@/components/Spotlight";

const sans = Inter({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "HirePattern: Reverse-engineer your next placement", template: "%s | HirePattern" },
  description: "Company interview patterns, resume gap analysis and a 30-day prep sprint.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} overflow-x-hidden`} suppressHydrationWarning>
      <head>
        {/* Enables entrance animations only when JS runs, so content is never stuck hidden. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('anim')" }} />
      </head>
      <body className="min-h-screen">
        <Spotlight />
        <Nav />
        <main className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6">{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-paper-faint sm:px-6">
            <span>© {new Date().getFullYear()} HirePattern</span>
            <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span>Company patterns are curated estimates, not guarantees.</span>
              <ClearData />
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}

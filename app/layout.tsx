import type { Metadata } from "next";
import { Inter, Newsreader } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["italic"],
  weight: ["400", "500"],
  variable: "--font-newsreader",
});

export const metadata: Metadata = {
  title: "Grammora — AI Writing Assistant",
  description:
    "Check grammar, spelling and clarity in seconds. Rewrite formal, friendly, concise or academic, and turn Bangla into polished English. Free to use.",
  openGraph: {
    title: "Grammora — AI Writing Assistant",
    description:
      "Grammar checks, rewrites and Bangla to English, in seconds. Free to use.",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Grammora — AI Writing Assistant",
    description:
      "Grammar checks, rewrites and Bangla to English, in seconds. Free to use.",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <body className={`${inter.variable} ${newsreader.variable}`}>
        {children}
      </body>
    </html>
  );
}

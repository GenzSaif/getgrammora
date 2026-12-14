import type { Metadata, Viewport } from "next";
import { Newsreader, Public_Sans } from "next/font/google";
import ServiceWorkerRegister from "./sw-register";
import "./globals.css";

const publicSans = Public_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-public-sans",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  weight: ["400", "500", "600"],
  variable: "--font-newsreader",
});

export const viewport: Viewport = {
  themeColor: "#0a7d57",
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Grammora — Writing Assistant",
  description:
    "Check grammar, spelling and clarity in seconds. Rewrite formal, friendly, concise or academic, and turn Bangla into polished English. Free to use.",
  appleWebApp: {
    capable: true,
    title: "Grammora",
    statusBarStyle: "default",
  },
  icons: {
    apple: "/icons/apple",
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
  },
  openGraph: {
    title: "Grammora — Writing Assistant",
    description:
      "Grammar checks, rewrites and Bangla to English, in seconds. Free to use.",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "Grammora — Writing Assistant",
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
    <html lang="en" suppressHydrationWarning>
      <body className={`${publicSans.variable} ${newsreader.variable}`}>
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}

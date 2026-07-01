import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { MobileNav } from "./components/MobileNav";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Loku AIアシスタント",
  description: "Loku LINE管理・AI返信支援ツール",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ja"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <MobileNav />
        {/* モバイル: top-12(ヘッダー分) + pb-16(ボトムナビ分) */}
        <div className="lg:contents pt-12 pb-16 lg:pt-0 lg:pb-0">
          {children}
        </div>
      </body>
    </html>
  );
}

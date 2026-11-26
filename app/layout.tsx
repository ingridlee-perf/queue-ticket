import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "抽號碼牌",
  description: "要我做事？先抽號碼牌排隊。想插隊請備好飲料或小餅乾。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700;900&family=Space+Mono:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <header className="top">
          <Link href="/" className="brand">
            <span className="brand-dot" /> 抽號碼牌
          </Link>
          <nav>
            <Link href="/">排隊看板</Link>
            <Link href="/admin">後台</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="foot">Fast Pass 只收 🧋 飲料 與 🍪 小餅乾，恕不接受現金與甜言蜜語</footer>
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "순보유 원금 기반 실전 수익률 계산기",
  description: "자금 유입 타이밍 착시를 제거한 진짜 연평균 수익률을 계산해 보세요.",
  keywords: [
    "주식 수익률 계산기",
    "CAGR 계산기",
    "가중평균원금",
    "수익률 계산",
    "연평균 수익률",
    "연평균 수익률 계산기",
    "주식 수익률",
    "수익률 계산기",
    "수익률",
  ],
  // 핵심: verification 객체 안에 각 서비스의 ID만 전달
  verification: {
    // google-site-verification 태그의 content 속성값만 입력
    google: "QtK-ySWxVUJzWg1fGBx1bwXUT-LVeMHrgTrSJl3FbT0",
    // naver 등 공식 지원 항목이 아닌 경우 other를 통해 태그 이름과 값을 지정
    other: {
      "naver-site-verification": "1d5e5da86deed135cc73f5351d1bdaa6eb98acdb",
    },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body className="antialiased bg-slate-50">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fable Local｜本機 AI 控制台",
  description: "在本機安全操作 Fable Fusion 27B 的專屬入口。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body>{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";
import ChatWidget from "@/components/ChatWidget";
import { clinic } from "@/lib/clinic";

export const metadata: Metadata = {
  title: `${clinic.name} ${clinic.tagline} | ${clinic.city}`,
  description: `احجز موعدك في ${clinic.name} ${clinic.tagline} ب${clinic.city}. أسعار واضحة وحجز أونلاين ومساعد ذكي يرد على أسئلتك.`,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@600;700;800&family=IBM+Plex+Sans+Arabic:wght@400;500;600&display=swap" rel="stylesheet" />
      </head>
      <body>
        {children}
        <ChatWidget />
      </body>
    </html>
  );
}

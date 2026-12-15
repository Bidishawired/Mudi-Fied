import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mudi-Fied — Digital Khata for Neighbourhood Retail",
  description:
    "AI-assisted WhatsApp order intake, customer memory, and daily delivery & collection khata for kirana stores and home kitchens.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}

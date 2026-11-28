import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NusaLOS — Corporate Credit Origination",
  description: "Loan Origination System for corporate, SOE and municipal lending: pipeline to disbursement.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}

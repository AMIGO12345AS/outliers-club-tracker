import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import "./phone.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#05070b",
  colorScheme: "dark",
};

export const metadata: Metadata = {
  title: "Outliers Club · Community tracker",
  description: "Your Outliers Club programme and community workspace.",
  icons: {
    icon: { url: "/outliers-emblem.png", type: "image/png", sizes: "128x128" },
    apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={plusJakarta.variable}>
      <body>{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";
import "./phone.css";
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a0c10",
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
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

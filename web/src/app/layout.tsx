import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SCHOOL } from "@/config/school.config";
import { WebsiteContentProvider } from "@/context/WebsiteContentContext";
import { AuthFetchGuard } from "@/components/AuthFetchGuard";

export const metadata: Metadata = {
  title: SCHOOL.name,
  description: `${SCHOOL.name}, ${SCHOOL.taluk} — ${SCHOOL.tagline}. Quality education from Pre-Nursery to Class 5.`,
  appleWebApp: { capable: true, title: SCHOOL.shortName.replace(/ School$/, ""), statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#0f1e3d",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" style={{ margin: 0, padding: 0 }}>
      <body style={{ margin: 0, padding: 0, overflowX: "hidden" }}>
        <AuthFetchGuard />
        <WebsiteContentProvider>{children}</WebsiteContentProvider>
      </body>
    </html>
  );
}

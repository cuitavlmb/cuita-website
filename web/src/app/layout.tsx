import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Namma Raithara Marukatte", description: "ನಮ್ಮ ರೈತರ ಮಾರುಕಟ್ಟೆ — farmers' market app for Karnataka" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="kn">
      <body>{children}</body>
    </html>
  );
}

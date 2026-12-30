import type { Metadata } from "next";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "RIFTBREAK 3D — Tactical Hero Shooter",
  description:
    "Standalone 3D FPS Hero Shooter built with Three.js WebGL. Choose from 5 unique heroes with custom 3D weapons and Q/E/X abilities inside a shifting Rift arena.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="az">
      <body className="min-h-screen bg-[#060913] text-[#f4f6fb] antialiased selection:bg-rose-500/30 selection:text-white">
        <I18nProvider>{children}</I18nProvider>
      </body>
    </html>
  );
}

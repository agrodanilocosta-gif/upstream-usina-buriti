import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Upstream — Gestão de Fila de Descarga • Usina Buriti",
  description:
    "Sistema de gestão de fila de descarga, análise e logística — Usina Buriti • Pedra Agroindustrial S/A",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Upstream",
  },
};

export const viewport: Viewport = {
  themeColor: "#072f1c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}

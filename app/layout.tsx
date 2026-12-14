import type { Metadata } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { cookies } from "next/headers";
import { Toast } from "@/components/toast";
import "./globals.css";

const testo = Inter({ subsets: ["latin"], variable: "--font-testo", display: "swap" });
const titoli = Space_Grotesk({ subsets: ["latin"], variable: "--font-titoli", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Gestionale NB Computers", template: "%s · Gestionale NB Computers" },
  robots: { index: false, follow: false },
};

// Ogni pagina dipende da chi è entrato: nessuna va mai messa in una cache condivisa.
export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const tema = (await cookies()).get("tema")?.value === "dark" ? "dark" : "light";
  return (
    <html lang="it" data-theme={tema} className={`${testo.variable} ${titoli.variable}`}>
      <body>
        {children}
        <Toast />
      </body>
    </html>
  );
}

import type { Metadata } from "next"
// Font dentro il progetto (pacchetto «geist»), non scaricati da Google al build: su Vercel il download
// a volte falliva e bloccava il deploy (10/12/2026)
import { GeistSans } from "geist/font/sans"
import { GeistMono } from "geist/font/mono"
import "./globals.css"

export const metadata: Metadata = {
  title: "Reglo CRM",
  description: "CRM Sales per il team commerciale Reglo",
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="it" className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  )
}

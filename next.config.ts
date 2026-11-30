import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Sezioni tolte dal CRM sales (richiesta founder, 30/11/2026): le pagine restano nel
  // codice ma non sono più raggiungibili. Per riattivarle: togli il redirect e rimetti
  // la voce in components/layout/app-sidebar.tsx.
  async redirects() {
    return [
      "/bacheca",
      "/admin/gestione-news",
      "/admin/gestione-sales",
      "/admin/gestione-contratti",
    ].flatMap((source) => [
      { source, destination: "/", permanent: false },
      { source: `${source}/:path*`, destination: "/", permanent: false },
    ])
  },
};

export default nextConfig;

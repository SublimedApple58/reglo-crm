import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Sezioni tolte dal CRM sales (richieste founder, 30/11/2026): le pagine restano nel
  // codice ma non sono più raggiungibili. Pipeline è la pagina di atterraggio.
  // Per riattivarne una: togli il redirect e rimetti la voce in
  // components/layout/app-sidebar.tsx.
  async redirects() {
    const landing = "/pipeline"
    return [
      { source: "/", destination: landing, permanent: false },
      ...[
        "/bacheca",
        "/commissioni",
        "/metriche",
        "/risorse",
        "/admin/gestione-news",
        "/admin/gestione-sales",
        "/admin/gestione-contratti",
        "/admin/gestione-risorse",
        "/admin/gestione-home",
      ].flatMap((source) => [
        { source, destination: landing, permanent: false },
        { source: `${source}/:path*`, destination: landing, permanent: false },
      ]),
      // Sostituita dalla finestra delle regioni in Assegnazioni (dicembre 2026)
      { source: "/admin/assegnazioni/:salesId", destination: "/admin/assegnazioni", permanent: false },
    ]
  },
};

export default nextConfig;

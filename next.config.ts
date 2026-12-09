import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Sezioni tolte dal CRM sales (richieste founder, 30/11/2026): le pagine restano nel
  // codice ma non sono più raggiungibili e portano alla Home (sezione 9, dicembre 2026).
  // Per riattivarne una: togli il redirect e rimetti la voce in
  // components/layout/app-sidebar.tsx.
  async redirects() {
    const landing = "/"
    return [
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
      // La mappa ora è una vista della Pipeline (specifiche sezione 11)
      { source: "/pipeline/mappa", destination: "/pipeline?vista=mappa", permanent: false },
    ]
  },
};

export default nextConfig;

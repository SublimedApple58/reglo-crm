import { cookies } from "next/headers"

// «Vedi come…» (Gabriele, 31/12/2026): dal menu ••• Gabriele guarda il CRM come uno dei sales, per provare
// quello che si costruisce. È SOLA LETTURA: finché è attivo ogni scrittura del server è rifiutata
// (database in lib/db, Google in lib/google/client.ts, file in lib/storage/r2.ts, email in lib/email.ts),
// altrimenti le prove finirebbero scritte a nome del sales.

export const VIEW_COOKIE = "crm_vedi_come"
/** Chi può usarlo: solo Gabriele Ruzzu. */
export const VIEW_AS_USERS = ["u_gabriele"]
/** Dopo 8 ore torna da solo. */
export const VIEW_MAX_AGE = 8 * 3600

export const READ_ONLY = "Stai guardando il CRM come un sales: sola lettura"

/** Id del sales che si sta guardando, dal cookie (fuori da una richiesta: null). */
export async function viewedId(): Promise<string | null> {
  try {
    return (await cookies()).get(VIEW_COOKIE)?.value || null
  } catch {
    return null
  }
}

/** Da chiamare prima di ogni scrittura fuori dal database. */
export async function assertCanWrite() {
  if (await viewedId()) throw new Error(READ_ONLY)
}

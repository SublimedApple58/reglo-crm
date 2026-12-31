import { neon, neonConfig } from "@neondatabase/serverless"
import { drizzle } from "drizzle-orm/neon-http"
import { isWriteSql } from "@/lib/sql-write"
import { READ_ONLY, viewedId } from "@/lib/view-as"
import * as schema from "./schema"

// «Vedi come…» (lib/view-as.ts): ogni query passa da qui, e le scritture sono rifiutate finché è attivo.
// Segno solo interno, tolto prima di spedire la richiesta.
const UNGUARDED = "crmUnguarded"

neonConfig.fetchFunction = async (url: string, init: RequestInit & Record<string, unknown>) => {
  const { [UNGUARDED]: unguarded, ...request } = init
  if (!unguarded) {
    const body = JSON.parse(String(request.body)) as { query?: string; queries?: { query: string }[] }
    const texts = body.queries ? body.queries.map((q) => q.query) : [body.query ?? ""]
    if (texts.some(isWriteSql) && (await viewedId())) throw new Error(READ_ONLY)
  }
  return fetch(url, request as RequestInit)
}

export const db = drizzle(neon(process.env.DATABASE_URL!), { schema })

/** Senza il blocco di «Vedi come…»: solo per login e rinnovo dei token Google. */
export const systemDb = drizzle(neon(process.env.DATABASE_URL!, { fetchOptions: { [UNGUARDED]: true } }), { schema })

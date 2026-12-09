import { bookablePeople, slotsOf, TEAM_ROLES } from "@/lib/booking-server"
import { PROVINCE_NAMES } from "@/lib/constants"

/**
 * Dati delle pagine di prenotazione. Con `slug` il link personale (solo quella persona), senza la
 * pagina del team: i venditori con almeno un orario libero. Al browser va solo ciò che serve.
 */
export async function loadBooking(slug?: string) {
  const all = await bookablePeople()
  const chosen = slug ? all.filter((p) => p.slug === slug) : all.filter((p) => TEAM_ROLES.has(p.role))
  const slots = await slotsOf(chosen)
  const people = chosen
    .filter((p) => slug || slots[p.id].length > 0)
    .map((p) => ({ id: p.id, slug: p.slug, name: p.name, color: p.color, avatar: p.avatar, slots: slots[p.id] }))
  const provinces = Object.entries(PROVINCE_NAMES)
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "it"))
  return { people, provinces }
}

import { anySlots, DURATIONS, TEAM } from "@/lib/booking"
import { peopleOf, slotsOfLink } from "@/lib/booking-server"
import { PROVINCE_NAMES } from "@/lib/constants"

/**
 * Dati delle pagine di prenotazione. Con `slug` il link personale (solo quella persona), senza la
 * pagina del team (Aurora e Gabriele, orari uniti). Al browser vanno solo nome e foto, mai chi ha quale orario.
 */
export async function loadBooking(slug: string = TEAM) {
  const chosen = await peopleOf(slug)
  const slots = await slotsOfLink(chosen)
  const now = new Date()
  const any = Object.fromEntries(DURATIONS.map((m) => [m, anySlots(now, m)])) as typeof slots
  const people = chosen.map((p) => ({ id: p.id, name: p.name, color: p.color, avatar: p.avatar }))
  const provinces = Object.entries(PROVINCE_NAMES)
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "it"))
  return { slug, people, slots, any, provinces }
}

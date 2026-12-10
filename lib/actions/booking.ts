"use server"

import { type BookingInput, isDuration, parseBooking } from "@/lib/booking"
import { cancelDemo, loadDemo, rescheduleDemo } from "@/lib/booking-manage"
import { bookablePeople } from "@/lib/booking-server"
import { type BookingResult, createBooking, peopleOf, slotsOfLink } from "@/lib/booking-server"
import { PROVINCE_NAMES } from "@/lib/constants"

// Azioni delle pagine pubbliche /prenota: chiunque le può chiamare, senza login.

export async function bookDemo(input: BookingInput): Promise<BookingResult> {
  // Bot che compilano anche il campo nascosto: risposta finta, nessuna prenotazione
  if (input?.website) return { ok: true, when: "", meetLink: null, emailSent: false, request: false, salesName: "", token: null }
  const data = parseBooking(input, PROVINCE_NAMES)
  if (typeof data === "string") return { ok: false, error: data }
  try {
    return await createBooking(data)
  } catch (e) {
    console.error("Prenotazione non riuscita", e)
    return { ok: false, error: "Non siamo riusciti a confermare la prenotazione. Riprovate tra poco." }
  }
}

/** Orari aggiornati di un link, dopo che uno è stato preso. */
export async function refreshSlots(slug: string) {
  const people = await peopleOf(slug)
  return people.length ? slotsOfLink(people) : null
}

/** «Annulla questo evento» dalla pagina della demo. */
export async function cancelBooking(token: string, reason: string) {
  try {
    return await cancelDemo(String(token), typeof reason === "string" ? reason : "")
  } catch (e) {
    console.error("Annullamento non riuscito", e)
    return { ok: false as const, error: "Non siamo riusciti ad annullare la demo. Riprovate tra poco." }
  }
}

/** Nuovo orario scelto da «Riprogramma». */
export async function rescheduleBooking(token: string, start: string, minutes: number, reason: string) {
  if (!isDuration(minutes)) return { ok: false as const, error: "Scegliete la durata." }
  try {
    return await rescheduleDemo(String(token), String(start), minutes, typeof reason === "string" ? reason : "")
  } catch (e) {
    console.error("Riprogrammazione non riuscita", e)
    return { ok: false as const, error: "Non siamo riusciti a spostare la demo. Riprovate tra poco." }
  }
}

/** Orari liberi del venditore della demo, dopo che uno è stato preso. */
export async function refreshRescheduleSlots(token: string) {
  const demo = await loadDemo(String(token))
  if (!demo?.sales.slug) return null
  const people = (await bookablePeople()).filter((p) => p.slug === demo.sales.slug)
  return people.length ? slotsOfLink(people) : null
}

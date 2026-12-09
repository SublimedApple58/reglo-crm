"use server"

import { type BookingInput, parseBooking } from "@/lib/booking"
import { bookablePeople, type BookingResult, createBooking, slotsOf } from "@/lib/booking-server"
import { PROVINCE_NAMES } from "@/lib/constants"

// Azioni delle pagine pubbliche /prenota: chiunque le può chiamare, senza login.

export async function bookDemo(input: BookingInput): Promise<BookingResult> {
  // Bot che compilano anche il campo nascosto: risposta finta, nessuna prenotazione
  if (input?.website) return { ok: true, when: "", meetLink: null, emailSent: false }
  const data = parseBooking(input, PROVINCE_NAMES)
  if (typeof data === "string") return { ok: false, error: data }
  try {
    return await createBooking(data)
  } catch (e) {
    console.error("Prenotazione non riuscita", e)
    return { ok: false, error: "Non siamo riusciti a confermare la prenotazione. Riprovate tra poco." }
  }
}

/** Orari aggiornati di un venditore, dopo che uno è stato preso. */
export async function refreshSlots(slug: string) {
  const person = (await bookablePeople()).find((p) => p.slug === slug)
  if (!person) return []
  return (await slotsOf([person]))[person.id]
}

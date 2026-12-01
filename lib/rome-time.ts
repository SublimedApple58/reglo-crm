// Orari «di parete» italiani, come testo "YYYY-MM-DDTHH:mm".
//
// autoscuole.follow_up_at e activities.scheduled_at dei follow-up («Follow-up con …») contengono
// l'ora italiana scritta come se fosse UTC: si leggono con wallFromStored, MAI convertendo il fuso.
// Le altre scheduled_at (meeting, task) sono istanti veri: si leggono con wallFromInstant.

const ROME = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Rome",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
})

const MONTHS = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]
const DAYS = ["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"]

export function wallFromInstant(date: Date | string): string {
  return ROME.format(new Date(date)).replace(" ", "T")
}

export function wallFromStored(date: Date | string): string {
  return new Date(date).toISOString().slice(0, 16)
}

/** Accetta sia l'ora italiana senza fuso sia un istante ISO (con Z o ±hh:mm). */
export function toWall(value: string): string {
  return /(Z|[+-]\d{2}:?\d{2})$/.test(value) ? wallFromInstant(value) : value.slice(0, 16)
}

export function storedFromWall(wall: string): Date {
  return new Date(`${wall.slice(0, 16)}:00.000Z`)
}

/** Istante vero corrispondente a un'ora italiana, ora legale compresa. */
export function instantFromWall(wall: string): Date {
  const target = storedFromWall(wall).getTime()
  let guess = target
  for (let i = 0; i < 2; i++) guess += target - storedFromWall(wallFromInstant(new Date(guess))).getTime()
  return new Date(guess)
}

export function addMinutes(wall: string, minutes: number): string {
  return wallFromStored(new Date(storedFromWall(wall).getTime() + minutes * 60_000))
}

/** Prossimo quarto d'ora, in ora italiana. */
export function nextQuarter(now = new Date()): string {
  const quarter = 15 * 60_000
  return wallFromInstant(new Date(Math.ceil(now.getTime() / quarter) * quarter))
}

/** «Oggi · 16:15», «Lun 30 nov · 16:15»; con l'anno solo se non è quello in corso. */
export function wallLabel(wall: string, { time = true } = {}): string {
  const today = wallFromInstant(new Date()).slice(0, 10)
  const day = wall.slice(0, 10)
  const date = storedFromWall(`${day}T00:00`)
  const label =
    day === today
      ? "Oggi"
      : `${DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}${
          day.slice(0, 4) === today.slice(0, 4) ? "" : ` ${day.slice(0, 4)}`
        }`
  return time ? `${label} · ${wall.slice(11, 16)}` : label
}

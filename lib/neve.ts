// Neve di Natale nel CRM (Gabriele, 23/12/2026): dal 1° dicembre all'Epifania compresa, poi sparisce da sola.
export function isSnowSeason(date: Date): boolean {
  const [month, day] = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Rome",
    month: "numeric",
    day: "numeric",
  })
    .format(date)
    .split("/")
    .map(Number)
  return month === 12 || (month === 1 && day <= 6)
}

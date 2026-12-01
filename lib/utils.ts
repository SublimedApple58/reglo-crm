import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { PROVINCE_NAMES } from "@/lib/constants"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Città e sigla, «Alatri (FR)»: la città sta nell'indirizzo, town contiene spesso la via. */
export function formatCity(a: { address: string | null; town: string; province: string }): string {
  const match = a.address?.match(/.*\b\d{5}\s+(.+?)\s+[A-Z]{2}(?:,\s*Italia)?\s*$/)
  return `${match?.[1] ?? a.town} (${a.province.toUpperCase()})`
}

export function formatProvince(code: string): string {
  const name = PROVINCE_NAMES[code.toUpperCase()]
  return name ? `${name} (${code.toUpperCase()})` : code
}

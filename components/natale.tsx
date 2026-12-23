"use client"

import { useSnow } from "@/components/snow"

/** Vero se le decorazioni si vedono: chi ha qualcosa sopra la foto (la corona della Classifica) fa spazio. */
export function useChristmas() {
  const { season, on } = useSnow()
  return season && on
}

/** Cappellino di Babbo Natale sopra una foto tonda: va dentro un contenitore `relative` grande quanto la foto. */
export function SantaHat({ size }: { size: number }) {
  if (!useChristmas()) return null
  return (
    <svg
      viewBox="0 0 64 48"
      aria-hidden="true"
      className="pointer-events-none absolute max-w-none"
      style={{ width: size * 0.9, left: size * -0.14, top: size * -0.36, transform: "rotate(-16deg)" }}
    >
      <path d="M9 36C12 18 22 5 37 5c11 0 18 8 20 20l-6 2c-2-5-4-7-7-8 3 5 5 11 6 17z" fill="#d62f2f" />
      <path d="M44 19c3 5 5 11 6 17h-9c0-7-1-12-3-16 2-1 4-1 6-1z" fill="#b42323" />
      <circle cx="55" cy="28" r="6" fill="#ffffff" stroke="#dcdcdc" strokeWidth="1.2" />
      <rect x="4" y="32" width="50" height="12" rx="6" fill="#ffffff" stroke="#dcdcdc" strokeWidth="1.2" />
    </svg>
  )
}

/** Neve che si accumula piano sul bordo alto di una card: contenitore `relative`, fuori dal suo overflow-hidden. */
export function SettledSnow() {
  if (!useChristmas()) return null
  return (
    <svg
      viewBox="0 0 224 28"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="neve-posata pointer-events-none absolute -top-2.5 left-0 h-7 w-full overflow-visible"
    >
      {/* Sul bianco della barra il bordo alto si vede solo se è un po' in ombra: niente contorni */}
      <defs>
        <linearGradient id="neve-posata" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e2e5e9" />
          <stop offset="0.45" stopColor="#f7f8f9" />
          <stop offset="1" stopColor="#ffffff" />
        </linearGradient>
      </defs>
      <path
        d="M0 25C-1 15 5 8 16 6C30 3 38 7 50 5C64 2 74 1 88 4C100 7 108 6 120 3C134 0 146 2 158 5C170 8 180 4 194 4C212 4 224 12 224 24C224 27 220 27 219 24C217 18 211 16 205 17C199 18 198 22 193 22C187 22 187 16 180 16C172 16 172 25 165 25C158 25 158 17 150 16.500C141 16 141 20 134 20C127 20 126 15.500 118 16C109 16.500 110 24 102 24C94 24 95 16.500 86 16C78 15.500 78 19 71 19C64 19 63 16 56 16.500C48 17 49 26 42 26C35 26 36 18 28 17C20 16 19 20 13 20C8 20 6 22 5 25C4 28 0 28 0 25Z"
        fill="url(#neve-posata)"
      />
    </svg>
  )
}

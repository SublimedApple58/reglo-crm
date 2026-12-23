"use client"

import { useEffect, useRef, useSyncExternalStore } from "react"
import { isSnowSeason } from "@/lib/neve"

const KEY = "crm_neve"
const EVENT = "crm:neve"

// Se il browser blocca localStorage la scelta vale solo finché la pagina resta aperta
let fallbackOff = false

function readOn() {
  try {
    return localStorage.getItem(KEY) !== "off"
  } catch {
    return !fallbackOff
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  window.addEventListener("storage", onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener("storage", onChange)
  }
}

export function setSnow(on: boolean) {
  fallbackOff = !on
  try {
    localStorage.setItem(KEY, on ? "on" : "off")
  } catch {
    // vale fallbackOff
  }
  window.dispatchEvent(new Event(EVENT))
}

/** `season`: siamo nel periodo delle feste. `on`: chi guarda non l'ha spenta. */
export function useSnow() {
  const season = useSyncExternalStore(subscribe, () => isSnowSeason(new Date()), () => false)
  const on = useSyncExternalStore(subscribe, readOn, () => false)
  return { season, on }
}

type Flake = { x: number; y: number; r: number; speed: number; sway: number; phase: number; alpha: number; crystal: boolean }

function newFlake(width: number, height: number): Flake {
  const depth = Math.random() // 0 = lontano (piccolo, lento, chiaro), 1 = vicino
  // Su fondo bianco i soli pallini sembrano polvere: i fiocchi vicini hanno la forma a sei punte
  const crystal = depth > 0.45
  return {
    x: Math.random() * width,
    y: Math.random() * height,
    r: crystal ? 3 + depth * 5 : 1 + depth * 2,
    speed: 18 + depth * 34,
    sway: 6 + Math.random() * 14,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.35 + depth * 0.35,
    crystal,
  }
}

function drawCrystal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, angle: number) {
  ctx.lineWidth = Math.max(1, r * 0.16)
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = angle + (i * Math.PI) / 3
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    ctx.moveTo(x, y)
    ctx.lineTo(x + cos * r, y + sin * r)
    // Le due alette di ogni punta
    for (const side of [-1, 1]) {
      const b = a + (side * Math.PI) / 4
      ctx.moveTo(x + cos * r * 0.55, y + sin * r * 0.55)
      ctx.lineTo(x + cos * r * 0.55 + Math.cos(b) * r * 0.35, y + sin * r * 0.55 + Math.sin(b) * r * 0.35)
    }
  }
  ctx.stroke()
}

/** Fiocchi sopra la pagina ma sotto le finestre (z-40 e z-50); non prendono mai i clic. */
export function Snow() {
  const { season, on } = useSnow()
  return season && on ? <SnowCanvas /> : null
}

function SnowCanvas() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current
    const ctx = canvas?.getContext("2d")
    if (!canvas || !ctx) return

    let width = 0
    let height = 0
    let flakes: Flake[] = []
    let frame = 0
    let last = 0

    function resize() {
      if (!canvas || !ctx) return
      const ratio = Math.min(window.devicePixelRatio || 1, 2)
      const oldWidth = width || window.innerWidth
      const oldHeight = height || window.innerHeight
      width = window.innerWidth
      height = window.innerHeight
      canvas.width = width * ratio
      canvas.height = height * ratio
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      const count = Math.min(70, Math.round((width * height) / 20000))
      flakes = Array.from({ length: count }, (_, i) => {
        const f = flakes[i]
        return f
          ? { ...f, x: (f.x / oldWidth) * width, y: (f.y / oldHeight) * height }
          : newFlake(width, height)
      })
    }

    function draw(now: number) {
      if (!ctx) return
      // Dopo una pausa (scheda nascosta) i fiocchi ripartono da dov'erano
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      ctx.clearRect(0, 0, width, height)
      ctx.fillStyle = ctx.strokeStyle = "#a3a3a3"
      ctx.lineCap = "round"
      for (const f of flakes) {
        f.y += f.speed * dt
        f.phase += dt * 0.7
        if (f.y > height + 10) {
          f.y = -10
          f.x = Math.random() * width
        }
        ctx.globalAlpha = f.alpha
        const x = f.x + Math.sin(f.phase) * f.sway
        if (f.crystal) {
          drawCrystal(ctx, x, f.y, f.r, f.phase * 0.5)
        } else {
          ctx.beginPath()
          ctx.arc(x, f.y, f.r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      frame = requestAnimationFrame(draw)
    }

    resize()
    frame = requestAnimationFrame(draw)
    window.addEventListener("resize", resize)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("resize", resize)
    }
  }, [])

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 h-full w-full print:hidden"
    />
  )
}

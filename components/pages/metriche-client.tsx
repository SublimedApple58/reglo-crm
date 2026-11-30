import { EyeOff } from "lucide-react"

// Segnaposto puramente decorativo: forme e cifre finte, nessun dato reale.
const BARS = [38, 52, 44, 68, 58, 82, 64, 90, 72, 56, 78, 94]
const ROWS = [72, 54, 86, 61, 78, 48]

export function MetricheClient() {
  return (
    <div className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6">
      <h1 className="text-[22px] font-semibold tracking-tight text-ink-900">Metriche</h1>

      <div className="relative mt-5 h-[min(660px,calc(100dvh-150px))] min-h-[420px] overflow-hidden rounded-[20px] border border-border-2 bg-surface">
        {/* Contenuto velato: inerte, fuori dal focus, dalla selezione e dai lettori di schermo */}
        <div
          inert
          aria-hidden="true"
          className="metriche-veil pointer-events-none absolute inset-0 select-none p-4 sm:p-6"
        >
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {["€ 0.000", "00%"].map((v) => (
              <div key={v} className="rounded-[18px] border border-border-1 bg-surface p-4 sm:p-5">
                <div className="mb-3 h-2.5 w-24 max-w-full rounded-full bg-ink-300" />
                <div className="font-mono text-[28px] leading-none font-semibold text-[#111111] sm:text-[36px]">{v}</div>
                <div className="mt-4 h-2.5 w-full rounded-full bg-surface-2">
                  <div className="h-full w-2/3 rounded-full bg-[#111111]" />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-[18px] border border-border-1 bg-surface p-4 sm:mt-4 sm:p-5">
            <div className="mb-4 h-2.5 w-32 rounded-full bg-ink-300" />
            <div className="flex h-[180px] items-end gap-2 sm:gap-3">
              {BARS.map((h, i) => (
                <div
                  key={i}
                  className="metriche-bar flex-1 rounded-t-[8px] bg-[#111111]"
                  style={{ height: `${h}%`, opacity: 0.35 + (h / 100) * 0.65, animationDelay: `${i * 140}ms` }}
                />
              ))}
            </div>
          </div>

          <div className="mt-3 rounded-[18px] border border-border-1 bg-surface p-4 sm:mt-4 sm:p-5">
            {ROWS.map((w, i) => (
              <div key={i} className="flex items-center gap-4 border-b border-border-2 py-3.5 last:border-0">
                <div className="h-3 rounded-full bg-[#111111]" style={{ width: `${w / 2}%` }} />
                <div className="h-3 flex-1 rounded-full bg-ink-300" />
                <div className="h-3 w-14 rounded-full bg-ink-500" />
              </div>
            ))}
          </div>
        </div>

        {/* Messaggio */}
        <div className="absolute inset-0 flex items-center justify-center bg-white/45 px-6">
          <div role="status" className="metriche-note flex max-w-[340px] flex-col items-center text-center">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-[#111111] text-white shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
              <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </div>
            <p className="text-[17px] leading-snug font-semibold tracking-tight text-[#111111]">
              Metriche in elaborazione dai founder.
            </p>
            <p className="mt-1.5 text-[14px] leading-relaxed text-ink-600">Saranno disponibili a breve.</p>
          </div>
        </div>
      </div>
    </div>
  )
}

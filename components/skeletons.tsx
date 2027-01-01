import { Skeleton } from "@/components/ui/skeleton"

// Skeleton di caricamento per le route della dashboard.
// Rispecchiano il layout reale di ogni pagina per evitare salti (layout shift)
// e dare feedback immediato durante la navigazione dalla sidebar.

function Line({ className = "" }: { className?: string }) {
  return <Skeleton className={`h-3.5 ${className}`} />
}

// ── Pipeline (toolbar + colonne Kanban) ──────────────────────────────
export function PipelineSkeleton() {
  return (
    <div className="flex h-[calc(100dvh-3rem)] flex-col bg-white md:h-screen">
      <div className="flex shrink-0 flex-col items-center gap-4 border-b border-[#efefef] px-4 pt-7 pb-5 sm:px-7">
        <Skeleton className="h-9 w-56 rounded-full" />
        <div className="flex w-full flex-wrap items-center justify-center gap-2.5">
          <Skeleton className="h-[52px] w-[520px] max-w-full rounded-full" />
          <Skeleton className="h-[52px] w-[52px] rounded-full" />
          <Skeleton className="h-[52px] w-[100px] rounded-full" />
          <Skeleton className="h-[52px] w-[122px] rounded-full" />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 gap-4 overflow-hidden px-4 pt-5 sm:px-7">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex w-[300px] shrink-0 flex-col gap-2.5 rounded-t-[18px] bg-[#f7f7f7] px-2.5 pt-4">
            <Skeleton className="mb-1 ml-1.5 h-8 w-32 rounded-full" />
            {Array.from({ length: 4 - (i % 3) }).map((_, j) => (
              <Skeleton key={j} className="h-[104px] w-full rounded-[18px]" />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Mappa (pannello sinistro + area mappa) ───────────────────────────
export function MapSkeleton() {
  return (
    <div className="grid h-screen grid-cols-[320px_1fr] overflow-hidden">
      <div className="flex min-h-0 flex-col border-r border-border-1 bg-surface">
        <div className="border-b border-border-1 p-4">
          <Skeleton className="mb-2 h-4 w-40" />
          <Skeleton className="mb-3 h-3 w-56" />
          <Skeleton className="h-8 w-full rounded-[999px]" />
        </div>
        <div className="flex flex-col gap-2 p-3">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-[12px]" />
          ))}
        </div>
      </div>
      <Skeleton className="h-full w-full rounded-none" />
    </div>
  )
}

// ── Home (dashboard: intestazione + card + widget) ───────────────────
export function HomeSkeleton() {
  return (
    <div className="mx-auto max-w-[1320px] px-9 pt-7 pb-[60px]">
      <Skeleton className="mb-2 h-9 w-80" />
      <Skeleton className="mb-8 h-4 w-[420px]" />
      <div className="mb-8 grid grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 rounded-[18px]" />
        ))}
      </div>
      <div className="grid grid-cols-[1fr_1fr] gap-6">
        {Array.from({ length: 2 }).map((_, col) => (
          <div key={col} className="overflow-hidden rounded-[18px] border border-border-1 bg-surface">
            <div className="border-b border-border-1 px-5 py-3.5">
              <Skeleton className="h-4 w-40" />
            </div>
            <div className="flex flex-col gap-3 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
                  <div className="flex-1">
                    <Line className="mb-1.5 w-2/3" />
                    <Line className="w-1/3" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Lista centrata (Attività) ────────────────────────────────────────
export function ListSkeleton() {
  return (
    <div className="mx-auto max-w-[720px] px-6 py-8">
      <Skeleton className="mb-1 h-6 w-48" />
      <Skeleton className="mb-6 h-4 w-72" />
      <div className="flex flex-col gap-2.5">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 rounded-[14px] border border-border-1 p-3.5">
            <Skeleton className="h-[18px] w-[18px] shrink-0 rounded-full" />
            <div className="flex-1">
              <Line className="mb-1.5 w-1/2" />
              <Line className="w-24" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Split list + dettaglio (Bacheca) ─────────────────────────────────
export function SplitListSkeleton() {
  return (
    <div className="grid h-[calc(100vh)] grid-cols-[360px_1fr]">
      <div className="flex flex-col border-r border-border-1 bg-surface">
        <div className="border-b border-border-1 p-4">
          <Skeleton className="h-5 w-40" />
        </div>
        <div className="flex flex-col gap-2 p-3">
          {Array.from({ length: 7 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full rounded-[12px]" />
          ))}
        </div>
      </div>
      <div className="px-8 py-7">
        <Skeleton className="mb-3 h-7 w-2/3" />
        <Skeleton className="mb-6 h-4 w-40" />
        <div className="flex flex-col gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <Line key={i} className={i % 3 === 2 ? "w-1/2" : "w-full"} />
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Tre colonne (Risorse) ────────────────────────────────────────────
export function ThreeColSkeleton() {
  return (
    <div className="grid h-[calc(100vh)] grid-cols-[230px_360px_1fr]">
      <div className="flex flex-col gap-2 border-r border-border-1 bg-bg p-3">
        <Skeleton className="mb-2 h-3 w-24" />
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-9 w-full rounded-[10px]" />
        ))}
      </div>
      <div className="flex flex-col gap-2 border-r border-border-1 p-3">
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton key={i} className="h-20 w-full rounded-[12px]" />
        ))}
      </div>
      <div className="px-8 py-7">
        <Skeleton className="mb-3 h-7 w-2/3" />
        <Skeleton className="mb-6 h-4 w-40" />
        <div className="flex flex-col gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <Line key={i} className={i % 3 === 2 ? "w-1/2" : "w-full"} />
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Calendario (toolbar + griglia + sidebar) ─────────────────────────
// Stesse misure di components/pages/calendario-client.tsx, così la pagina non salta.
export function CalendarSkeleton() {
  return (
    <div className="flex h-[calc(100dvh-3rem)] flex-col md:h-dvh">
      <div className="flex items-center justify-between px-7 pt-7 pb-5">
        <div>
          <Skeleton className="h-9 w-40" />
          <Skeleton className="mt-1 h-[19px] w-56" />
        </div>
        <Skeleton className="h-[52px] w-[52px] rounded-full" />
      </div>
      <div className="flex flex-wrap items-center gap-2.5 px-7 pb-4">
        <Skeleton className="h-10 w-10 rounded-full" />
        <Skeleton className="h-10 w-10 rounded-full" />
        <Skeleton className="h-10 w-[70px] rounded-full" />
        <Skeleton className="ml-2 h-6 w-40" />
        <div className="flex-1" />
        <Skeleton className="h-11 w-[248px] rounded-full" />
      </div>
      <div className="flex min-h-0 flex-1 border-t border-[#efefef] max-md:flex-col">
        <div className="min-h-0 flex-1 p-4">
          <Skeleton className="h-full w-full rounded-[14px]" />
        </div>
        <div className="flex w-60 shrink-0 flex-col gap-1 border-l border-[#efefef] px-4 py-5 max-md:hidden">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full rounded-[12px]" />
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Stat + tabella (Commissioni) ─────────────────────────────────────
export function StatsTableSkeleton() {
  return (
    <div className="mx-auto max-w-[1100px] px-6 py-6">
      <Skeleton className="mb-1 h-6 w-48" />
      <Skeleton className="mb-6 h-4 w-72" />
      <div className="mb-5 grid grid-cols-2 gap-4">
        <Skeleton className="h-32 rounded-[18px]" />
        <Skeleton className="h-32 rounded-[18px]" />
      </div>
      <TableRows />
    </div>
  )
}

// ── Form (Profilo) ───────────────────────────────────────────────────
export function FormSkeleton() {
  return (
    <div className="mx-auto max-w-[640px] px-6 py-8">
      <Skeleton className="mb-6 h-6 w-40" />
      <div className="mb-6 flex items-center gap-4">
        <Skeleton className="h-16 w-16 rounded-full" />
        <div className="flex-1">
          <Line className="mb-2 w-40" />
          <Line className="w-56" />
        </div>
      </div>
      <div className="flex flex-col gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i}>
            <Skeleton className="mb-1.5 h-3 w-24" />
            <Skeleton className="h-[38px] w-full rounded-[10px]" />
          </div>
        ))}
        <Skeleton className="mt-2 h-9 w-40 rounded-[999px]" />
      </div>
    </div>
  )
}

// ── Dettaglio autoscuola (main + sidebar destra) ─────────────────────
export function DetailSkeleton() {
  return (
    <div className="flex min-h-[calc(100dvh-3rem)] flex-wrap bg-white md:min-h-screen">
      <div className="min-w-0 flex-[999_1_460px] px-4 pt-5 max-sm:basis-full sm:px-8">
        <Skeleton className="h-9 w-24 rounded-full" />
        <div className="mt-4 flex flex-wrap items-start gap-4">
          <div className="min-w-[240px] flex-1">
            <Skeleton className="h-[34px] w-2/3 rounded-full" />
            <Skeleton className="mt-1.5 h-[18px] w-48 rounded-full" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-[52px] w-36 rounded-full" />
            <Skeleton className="h-[52px] w-[52px] rounded-full" />
            <Skeleton className="h-[52px] w-[52px] rounded-full" />
          </div>
        </div>
        <Skeleton className="mt-6 h-[161px] w-full rounded-[20px]" />
        <div className="mt-7 flex flex-col gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
              <div className="flex-1">
                <Line className="mb-1.5 w-40" />
                <Line className="mb-1.5 w-1/3" />
                <Line className="w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="min-w-0 flex-[1_1_300px] border-[#efefef] max-sm:basis-full max-sm:border-t sm:max-w-[380px] sm:border-l">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="border-b-8 border-[#f7f7f7] p-6 last:border-b-0">
            <Skeleton className="mb-4 h-5 w-28 rounded-full" />
            <Skeleton className="mb-2 h-5 w-full rounded-full" />
            <Skeleton className="h-5 w-2/3 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Tabella admin (intestazione + righe) ─────────────────────────────
function TableRows() {
  return (
    <div className="overflow-hidden rounded-[16px] border border-border-1">
      <div className="border-b border-border-1 bg-surface-2 px-5 py-3">
        <Skeleton className="h-3 w-full max-w-[520px]" />
      </div>
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-border-1 px-5 py-4 last:border-0">
          <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
          <div className="flex-1">
            <Line className="mb-1.5 w-48" />
            <Line className="w-56" />
          </div>
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-4 w-16" />
          <Skeleton className="h-6 w-16 rounded-[999px]" />
        </div>
      ))}
    </div>
  )
}

export function AdminTableSkeleton() {
  return (
    <div className="mx-auto max-w-[1200px] px-6 py-6">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <Skeleton className="mb-1 h-6 w-56" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-9 w-32 rounded-[999px]" />
      </div>
      <TableRows />
    </div>
  )
}

// ── Assegnazioni (caselle, mappa ed elenco regioni) ──────────────────
export function AssegnazioniSkeleton() {
  return (
    <div className="@container min-h-full bg-white">
      <div className="mx-auto max-w-[1180px] px-4 pt-8 pb-12 sm:px-7">
        <Skeleton className="h-9 w-52 rounded-full" />
        <Skeleton className="mt-1.5 h-[19px] w-full max-w-[560px] rounded-full" />
        <div className="mt-6 grid grid-cols-1 gap-3 @[480px]:grid-cols-2 @[900px]:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[147px] rounded-[20px]" />
          ))}
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 @[900px]:grid-cols-[minmax(0,1fr)_380px]">
          <Skeleton className="h-[600px] rounded-[20px]" />
          <Skeleton className="h-[600px] rounded-[20px]" />
        </div>
      </div>
    </div>
  )
}

// ── Disponibilità (griglia settimanale) ──────────────────────────────
export function WeekSkeleton() {
  return (
    <div className="min-h-full bg-white">
      <div className="mx-auto max-w-[1180px] px-4 pt-8 pb-12 sm:px-7">
        <div className="flex h-11 items-center">
          <Skeleton className="h-9 w-52 rounded-full" />
        </div>
        <div className="mt-4 flex h-[49px] items-center gap-7 border-b border-[#e3e3e3]">
          <Skeleton className="h-5 w-28 rounded-full" />
          <Skeleton className="h-5 w-48 rounded-full" />
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Skeleton className="h-10 w-10 rounded-full" />
          <Skeleton className="h-10 w-10 rounded-full" />
          <Skeleton className="ml-2 h-11 w-60 rounded-full" />
        </div>
        <Skeleton className="mt-8 h-[660px] w-full rounded-[20px]" />
      </div>
    </div>
  )
}

// ── The Office Gallery (polaroid) ────────────────────────────────────
export function GallerySkeleton() {
  return (
    <div className="@container min-h-full bg-white">
      <div className="mx-auto max-w-[1180px] px-4 pt-8 pb-16 sm:px-7">
        <Skeleton className="h-9 w-64 rounded-full" />
        <Skeleton className="mt-1.5 h-[38px] w-full rounded-[12px]" />
        <div className="mt-9 grid grid-cols-1 gap-x-8 gap-y-10 @[480px]:grid-cols-2 @[760px]:grid-cols-3 @[900px]:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[0.82] rounded-[4px]" />
          ))}
        </div>
      </div>
    </div>
  )
}

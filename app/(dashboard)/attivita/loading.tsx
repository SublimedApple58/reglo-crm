import { Skeleton } from "@/components/ui/skeleton"

// Stesse misure di components/pages/attivita-client.tsx, così la pagina non salta.
export default function Loading() {
  return (
    <div className="mx-auto max-w-[880px] px-7 pt-8 pb-12">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-[52px] w-[52px] rounded-full" />
      </div>
      <Skeleton className="mt-7 h-[52px] w-full rounded-full" />
      <Skeleton className="mt-8 mb-2 h-4 w-28" />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-start gap-[18px] py-3.5 sm:pl-6">
          <Skeleton className="mt-0.5 h-7 w-7 shrink-0 rounded-full" />
          <div className="flex-1">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="mt-2 h-[30px] w-24 rounded-[6px]" />
          </div>
        </div>
      ))}
    </div>
  )
}

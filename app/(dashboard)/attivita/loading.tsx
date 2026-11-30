import { Skeleton } from "@/components/ui/skeleton"

// Stesse misure di components/pages/attivita-client.tsx, così la pagina non salta.
export default function Loading() {
  return (
    <div>
      <div className="flex h-[57px] items-center justify-between border-b border-border-1 px-4">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-8 w-8 rounded-full" />
      </div>
      <div className="px-4 pt-4 pb-8">
        <Skeleton className="h-8 w-full max-w-[400px] rounded-full" />
        <Skeleton className="mt-5 mb-1 h-[18px] w-20" />
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-start gap-2.5 py-2 sm:pl-3.5">
            <Skeleton className="mt-[1.5px] h-4 w-4 shrink-0 rounded-full" />
            <div className="flex-1">
              <Skeleton className="h-[19px] w-64 max-w-full" />
              <Skeleton className="mt-1 h-[18px] w-16 rounded-[5px]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

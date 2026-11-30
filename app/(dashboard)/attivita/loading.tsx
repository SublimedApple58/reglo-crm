import { Skeleton } from "@/components/ui/skeleton"

// Stesse misure di components/pages/attivita-client.tsx, così la pagina non salta.
export default function Loading() {
  return (
    <div className="mx-auto max-w-[660px] px-5.25 pt-6 pb-9">
      <div className="flex items-center justify-between">
        <Skeleton className="h-6 w-42" />
        <Skeleton className="h-[39px] w-[39px] rounded-full" />
      </div>
      <Skeleton className="mt-5.25 h-[39px] w-full rounded-full" />
      <Skeleton className="mt-6 mb-1.5 h-3 w-21" />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-start gap-[13.5px] py-[10.5px] sm:pl-4.5">
          <Skeleton className="mt-[1.5px] h-5.25 w-5.25 shrink-0 rounded-full" />
          <div className="flex-1">
            <Skeleton className="h-4.5 w-2/3" />
            <Skeleton className="mt-1.5 h-[20.25px] w-18 rounded-[4.5px]" />
          </div>
        </div>
      ))}
    </div>
  )
}

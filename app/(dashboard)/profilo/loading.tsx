import { Skeleton } from "@/components/ui/skeleton"

// Stesse misure di components/pages/profilo-client.tsx, così la pagina non salta.
export default function Loading() {
  return (
    <div className="mx-auto max-w-[540px] px-5.25 pt-5.25 pb-9">
      <Skeleton className="h-6.75 w-24" />
      <div className="mt-5.25 flex flex-col items-center">
        <Skeleton className="h-21 w-21 rounded-full" />
        <Skeleton className="mt-3 h-5 w-36" />
        <Skeleton className="mt-0.75 h-3.5 w-44" />
      </div>
      <div className="-mx-5.25 mt-5.25 h-1.5 bg-[#f7f7f7]" />
      <div className="pt-4.5">
        <Skeleton className="mb-1.5 h-4 w-24" />
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex min-h-[42.75px] items-center justify-between">
            <Skeleton className="h-3.5 w-16" />
            <Skeleton className="h-3.5 w-36" />
          </div>
        ))}
      </div>
      <div className="-mx-5.25 mt-3 h-1.5 bg-[#f7f7f7]" />
      <div className="pt-4.5">
        <Skeleton className="mb-3.75 h-4 w-32" />
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i}>
              <Skeleton className="mb-1.5 h-3.5 w-28" />
              <Skeleton className="h-8.25 w-full rounded-[10.5px]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

import { Skeleton } from "@/components/ui/skeleton"

// Stesse misure di components/pages/profilo-client.tsx, così la pagina non salta.
export default function Loading() {
  return (
    <div className="flex min-h-[calc(100dvh-3rem)] flex-col md:min-h-dvh">
      <div className="mx-auto w-full max-w-[720px] flex-1 px-7 pt-7 pb-12">
        <Skeleton className="h-9 w-28" />
        <div className="mt-7 flex flex-col items-center">
          <Skeleton className="h-28 w-28 rounded-full" />
          <Skeleton className="mt-4 h-7 w-44" />
          <Skeleton className="mt-1 h-[19px] w-56" />
        </div>
        <div className="-mx-7 mt-7 h-2 bg-[#f7f7f7]" />
        <div className="pt-6">
          <Skeleton className="mb-2 h-[22px] w-28" />
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex min-h-[57px] items-center justify-between">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-44" />
            </div>
          ))}
        </div>
        <div className="-mx-7 mt-4 h-2 bg-[#f7f7f7]" />
        <div className="pt-6">
          <Skeleton className="mb-5 h-[22px] w-40" />
          <div className="flex flex-col gap-4">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i}>
                <Skeleton className="mb-2 h-[18px] w-36" />
                <Skeleton className="h-11 w-full rounded-[14px]" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="sticky bottom-0 z-10 border-t border-[#efefef] bg-white">
        <div className="mx-auto flex max-w-[720px] justify-end px-7 py-2">
          <Skeleton className="h-11 w-[153px] rounded-full" />
        </div>
      </div>
    </div>
  )
}

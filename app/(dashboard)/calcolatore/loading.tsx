import { Skeleton } from "@/components/ui/skeleton"

// Stesse misure di calcolatore.module.css, così la pagina non salta.
export default function Loading() {
  return (
    <div className="@container">
      <div className="px-[18px]">
        <div className="mx-auto flex max-w-[440px] flex-col gap-[30px] pb-12 @min-[900px]:grid @min-[900px]:max-w-[1080px] @min-[900px]:grid-cols-[minmax(0,1fr)_420px] @min-[900px]:items-start @min-[900px]:gap-x-14 @min-[900px]:gap-y-[34px]">
          <div className="flex flex-col gap-3.5 @min-[900px]:col-span-2 @min-[900px]:gap-[18px]">
            <Skeleton className="-mx-[18px] -mb-3 aspect-3/2 max-h-[360px] rounded-none @min-[900px]:mx-0 @min-[900px]:mt-6 @min-[900px]:mb-4 @min-[900px]:aspect-auto @min-[900px]:h-80 @min-[900px]:rounded-[24px]" />
            <Skeleton className="h-[42px] w-4/5 max-w-[500px] @min-[900px]:h-[53px]" />
            <Skeleton className="h-6 w-full max-w-[600px] @min-[900px]:h-[27px]" />
          </div>
          <div className="flex flex-col gap-[30px]">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex flex-col gap-3">
                <Skeleton className="h-6 w-56" />
                <Skeleton className="h-14 w-full rounded-[14px]" />
              </div>
            ))}
          </div>
          <Skeleton className="h-[380px] w-full rounded-[22px]" />
        </div>
      </div>
    </div>
  )
}

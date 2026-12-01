import { Skeleton } from "@/components/ui/skeleton"

// Stesse misure di calcolatore-client.tsx, così la pagina non salta.
export default function Loading() {
  return (
    <div className="mx-auto max-w-[1180px] px-4 pt-8 pb-14 sm:px-7">
      <Skeleton className="h-9 w-44" />
      <Skeleton className="mt-2 h-5 w-full max-w-[520px]" />
      <Skeleton className="mt-7 h-[625px] w-full rounded-[28px]" />
    </div>
  )
}

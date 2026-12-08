import { Skeleton } from '../ui/Skeleton'
import { cn } from '../../lib/cn'

type SkeletonBlockProps = {
  className?: string
}

/** Filter / search row used above most list pages. */
export function FiltersSkeleton({ className }: SkeletonBlockProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-center',
        className,
      )}
      aria-hidden
    >
      <Skeleton className="h-10 w-full max-w-md" rounded="full" />
      <Skeleton className="h-10 w-36" rounded="full" />
      <Skeleton className="h-10 w-40" rounded="full" />
    </div>
  )
}

/** Primary data table / board card. */
export function TableSkeleton({
  className,
  rows = 6,
}: SkeletonBlockProps & { rows?: number }) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border border-border bg-surface shadow-md',
        className,
      )}
      aria-hidden
    >
      <Skeleton className="h-11 w-full rounded-none" />
      <div className="space-y-3 p-4">
        {Array.from({ length: rows }).map((_, index) => (
          <Skeleton key={index} className="h-10 w-full" rounded="lg" />
        ))}
      </div>
    </div>
  )
}

/** List pages: filters + table (Users, Organisation, Orders, Menu catalogue). */
export function ListPageSkeleton({
  className,
  showTabs = false,
}: SkeletonBlockProps & { showTabs?: boolean }) {
  return (
    <div className={cn('space-y-4', className)} aria-hidden>
      {showTabs ? <Skeleton className="h-11 w-56" rounded="full" /> : null}
      <FiltersSkeleton />
      <TableSkeleton />
    </div>
  )
}

/** Roles-style list + detail panes. */
export function SplitPageSkeleton({ className }: SkeletonBlockProps) {
  return (
    <div
      className={cn('grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]', className)}
      aria-hidden
    >
      <Skeleton className="h-80 w-full" rounded="xl" />
      <Skeleton className="h-80 w-full max-w-3xl" rounded="xl" />
    </div>
  )
}

/** Menu Today’s board: date strip + grouped rows. */
export function BoardPageSkeleton({ className }: SkeletonBlockProps) {
  return (
    <div className={cn('space-y-4', className)} aria-hidden>
      <Skeleton className="h-11 w-56" rounded="full" />
      <Skeleton className="h-20 w-full" rounded="xl" />
      <div className="space-y-4">
        {Array.from({ length: 2 }).map((_, section) => (
          <div
            key={section}
            className="overflow-hidden rounded-xl border border-border bg-surface shadow-md"
          >
            <Skeleton className="h-11 w-full rounded-none" />
            <div className="space-y-3 p-4">
              {Array.from({ length: 3 }).map((_, row) => (
                <Skeleton key={row} className="h-12 w-full" rounded="lg" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Dashboard overview layout. */
export function DashboardPageSkeleton({ className }: SkeletonBlockProps) {
  return (
    <div className={cn('space-y-6', className)} aria-hidden>
      <div className="flex flex-col gap-4 sm:flex-row sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-9 w-44" rounded="lg" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-10 w-32" rounded="full" />
          <Skeleton className="h-10 w-32" rounded="full" />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div
            key={index}
            className="rounded-xl border border-border bg-surface p-4 shadow-md"
          >
            <Skeleton className="h-4 w-24" />
            <Skeleton className="mt-3 h-8 w-20" rounded="lg" />
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-4 shadow-md lg:col-span-2">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="mt-6 h-48 w-full" rounded="xl" />
        </div>
        <div className="rounded-xl border border-border bg-surface p-4 shadow-md">
          <Skeleton className="h-5 w-36" />
          <div className="mt-4 space-y-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-11 w-full" rounded="lg" />
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-surface p-4 shadow-md">
        <Skeleton className="h-5 w-32" />
        <div className="mt-4 space-y-3">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-10 w-full" rounded="lg" />
          ))}
        </div>
      </div>
    </div>
  )
}

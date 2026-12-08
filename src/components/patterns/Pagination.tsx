import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'

export type PaginationProps = {
  page: number
  pageSize: number
  total: number
  onPageChange: (page: number) => void
  className?: string
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
  className,
}: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize))
  const safePage = Math.min(page, pageCount)
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1
  const end = Math.min(safePage * pageSize, total)

  const pages = Array.from({ length: pageCount }, (_, index) => index + 1).filter(
    (item) =>
      item === 1 ||
      item === pageCount ||
      Math.abs(item - safePage) <= 1,
  )

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-border px-5 py-4',
        className,
      )}
    >
      <p className="min-w-0 text-sm text-ink-muted">
        Showing <span className="font-medium text-ink">{start}</span>–
        <span className="font-medium text-ink">{end}</span> of{' '}
        <span className="font-medium text-ink">{total}</span>
      </p>

      <div className="flex shrink-0 flex-wrap items-center gap-1">
        <button
          type="button"
          aria-label="Previous page"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="inline-flex size-9 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-ink shadow-sm transition hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="size-4" aria-hidden />
        </button>

        {pages.map((item, index) => {
          const prev = pages[index - 1]
          const showGap = prev != null && item - prev > 1
          return (
            <span key={item} className="contents">
              {showGap ? (
                <span className="px-1 text-ink-faint" aria-hidden>
                  …
                </span>
              ) : null}
              <button
                type="button"
                aria-label={`Page ${item}`}
                aria-current={item === safePage ? 'page' : undefined}
                onClick={() => onPageChange(item)}
                className={cn(
                  'inline-flex size-9 cursor-pointer items-center justify-center rounded-xl text-sm font-semibold transition',
                  item === safePage
                    ? 'bg-brand text-white shadow-sm'
                    : 'border border-border bg-surface text-ink shadow-sm hover:bg-canvas',
                )}
              >
                {item}
              </button>
            </span>
          )
        })}

        <button
          type="button"
          aria-label="Next page"
          disabled={safePage >= pageCount}
          onClick={() => onPageChange(safePage + 1)}
          className="inline-flex size-9 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-ink shadow-sm transition hover:bg-canvas disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  )
}

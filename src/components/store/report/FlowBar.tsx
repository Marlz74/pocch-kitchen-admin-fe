import { cn } from '../../../lib/cn'

export type FlowSegment = {
  key: string
  label: string
  value: number
  /** Tailwind background class for the bar and the legend dot. */
  color: string
}

/** One stacked bar showing how a whole splits up, with an optional legend. */
export function FlowBar({
  segments,
  total,
  thin,
  legend = true,
  format = (n) => String(n),
}: {
  segments: FlowSegment[]
  total: number
  thin?: boolean
  legend?: boolean
  format?: (value: number) => string
}) {
  const shown = segments.filter((segment) => segment.value > 0)

  return (
    <div>
      <div
        className={cn('flex w-full overflow-hidden rounded-full bg-canvas', thin ? 'h-1.5' : 'h-3')}
        role="img"
        aria-label={shown.map((s) => `${s.label} ${format(s.value)}`).join(', ')}
      >
        {total > 0
          ? shown.map((segment) => (
              <div
                key={segment.key}
                className={cn('h-full first:rounded-l-full last:rounded-r-full', segment.color)}
                style={{ width: `${(segment.value / total) * 100}%` }}
                title={`${segment.label}: ${format(segment.value)}`}
              />
            ))
          : null}
      </div>
      {legend ? (
        <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
          {segments.map((segment) => (
            <li key={segment.key} className={cn('flex items-center gap-1.5', segment.value === 0 && 'opacity-50')}>
              <span className={cn('size-2 rounded-full', segment.color)} aria-hidden />
              {segment.label}
              <span className="font-semibold tabular-nums text-ink">{format(segment.value)}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

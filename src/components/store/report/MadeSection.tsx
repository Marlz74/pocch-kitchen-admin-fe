import { useMemo, useState } from 'react'
import { Utensils } from 'lucide-react'
import { share, type StoreReport } from '../../../api/store'
import { matchesSearch } from '../../../lib/lists'
import { SearchBox } from '../../patterns/SearchBox'
import { ShowMore } from '../../patterns/ShowMore'
import { HIGH_RETURN, MadeCard } from './MadeCard'

const LIMIT = 6

type Made = StoreReport['production'][number]

/** Items with a lot coming back first, then the biggest amounts made. */
function sortMade(rows: Made[]): Made[] {
  return [...rows].sort((a, b) => {
    const aBack = share(a.returned, a.sent) ?? 0
    const bBack = share(b.returned, b.sent) ?? 0
    const aFlag = aBack >= HIGH_RETURN ? 1 : 0
    const bFlag = bBack >= HIGH_RETURN ? 1 : 0
    if (aFlag !== bFlag) return bFlag - aFlag
    if (aFlag && aBack !== bBack) return bBack - aBack
    return Number(b.produced) - Number(a.produced) || a.item.localeCompare(b.item)
  })
}

/** "What the kitchen made": one card per item, cut short when the list is long. */
export function MadeSection({
  report,
  emptyLabel,
  expanded,
  onExpandedChange,
}: {
  report: StoreReport | null
  emptyLabel: string
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
}) {
  const [search, setSearch] = useState('')
  const rows = useMemo(() => sortMade(report?.production ?? []), [report])
  const found = rows.filter((row) => matchesSearch(row.item, search))
  const shown = expanded || search ? found : found.slice(0, LIMIT)

  return (
    <section id="report-made" className="scroll-mt-24 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">What the kitchen made</h2>
          <p className="text-xs text-ink-muted">
            How much of each, and where it went{rows.length > 1 ? '. Anything with a lot coming back is shown first.' : ''}
          </p>
        </div>
        {rows.length > LIMIT ? <SearchBox value={search} onChange={setSearch} placeholder="Find something made…" className="w-full sm:w-64" /> : null}
      </div>

      {!report ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {[0, 1].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-2xl border border-border bg-surface" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border bg-surface px-6 py-10 text-center">
          <Utensils className="size-6 text-ink-faint" aria-hidden />
          <p className="font-medium text-ink">Nothing cooked {emptyLabel} yet</p>
          <p className="text-sm text-ink-muted">Start a batch on the Production tab, and record what it made.</p>
        </div>
      ) : found.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-surface px-6 py-8 text-center text-sm text-ink-muted">
          Nothing made matches “{search.trim()}”.
        </p>
      ) : (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {shown.map((row) => (
              <MadeCard key={row.item} made={row} places={report.destinations.filter((d) => d.item === row.item)} />
            ))}
          </div>
          {!search ? (
            <div className="flex justify-center">
              <ShowMore total={found.length} limit={LIMIT} expanded={expanded} onToggle={() => onExpandedChange(!expanded)} noun="things made" />
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}

import { useState } from 'react'
import { qty, unitLabel, type StoreReport } from '../../../api/store'
import { cn } from '../../../lib/cn'
import { matchesSearch } from '../../../lib/lists'
import { SearchBox } from '../../patterns/SearchBox'
import { ShowMore } from '../../patterns/ShowMore'
import { Badge, Checkbox } from '../../ui'
import { FlowBar } from './FlowBar'

type View = 'usage' | 'store'

const LIMIT = 10

type StoreRow = StoreReport['store'][number]

/** Something happened to it in the period, or it needs restocking. */
function moved(row: StoreRow): boolean {
  return [row.received, row.returned, row.taken, row.damaged, row.counted, row.corrections].some((n) => Number(n) !== 0) || row.is_low
}

/** Dry stock: how it was used in cooking, and the store's start-to-end balance. */
export function DryStockReport({ report }: { report: StoreReport }) {
  const [view, setView] = useState<View>('usage')
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [allItems, setAllItems] = useState(false)

  // Most taken first, so the big users are never hidden.
  const usage = [...report.usage].sort((a, b) => Number(b.taken) - Number(a.taken)).filter((row) => matchesSearch(row.item, search))
  const quiet = report.store.filter((row) => !moved(row)).length
  const store = report.store.filter((row) => (allItems || moved(row)) && matchesSearch(row.item, search))
  const rows = view === 'usage' ? usage : store
  const searchable = report.store.length > LIMIT || report.usage.length > LIMIT
  const showQuiet = view === 'store' && quiet > 0
  const cut = expanded || search ? rows.length : LIMIT

  function switchView(next: View) {
    setView(next)
    setExpanded(false)
  }

  return (
    <section className="rounded-2xl border border-border bg-surface shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">Dry stock</h2>
          <p className="text-xs text-ink-muted">
            {view === 'usage' ? 'What was taken from the store, and the outcome' : 'The store from start to end of the period'}
          </p>
        </div>
        <div role="tablist" className="inline-flex rounded-full border border-border bg-canvas p-0.5">
          {(
            [
              ['usage', 'Used in cooking'],
              ['store', 'Store balance'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={view === id}
              onClick={() => switchView(id)}
              className={cn(
                'cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition',
                view === id ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted hover:text-ink',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {searchable || showQuiet ? (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-5 py-3">
        {searchable ? <SearchBox value={search} onChange={setSearch} placeholder="Find a dry stock item…" className="w-full sm:w-64" /> : null}
        {showQuiet ? (
          <Checkbox
            label={`Also show ${quiet} item${quiet === 1 ? '' : 's'} with no change`}
            checked={allItems}
            onCheckedChange={(checked) => {
              setAllItems(checked)
              setExpanded(false)
            }}
          />
        ) : null}
      </div>
      ) : null}

      {search && rows.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">No dry stock item matches “{search.trim()}”.</p>
      ) : view === 'usage' ? (
        <Usage rows={usage.slice(0, cut)} />
      ) : (
        <Balance rows={store.slice(0, cut)} quiet={quiet} />
      )}

      {!search ? (
        <div className="flex justify-center border-t border-border px-5 py-2 empty:hidden">
          <ShowMore total={rows.length} limit={LIMIT} expanded={expanded} onToggle={() => setExpanded((v) => !v)} />
        </div>
      ) : null}
    </section>
  )
}

function Usage({ rows }: { rows: StoreReport['usage'] }) {
  if (rows.length === 0) {
    return <p className="px-5 py-8 text-center text-sm text-ink-muted">No dry stock was taken for cooking in this period.</p>
  }

  return (
    <ul className="divide-y divide-border">
      {rows.map((row) => {
        const taken = Number(row.taken)
        const damaged = Number(row.damaged)
        return (
          <li key={row.item} className="grid gap-3 px-5 py-3.5 sm:grid-cols-[12rem_1fr] sm:items-center">
            <div className="min-w-0">
              <p className="truncate font-medium text-ink">{row.item}</p>
              <p className="text-xs text-ink-muted tabular-nums">
                {unitLabel(taken, row.unit)} taken · {row.batches} batch{row.batches === 1 ? '' : 'es'}
              </p>
            </div>
            <div className="min-w-0">
              <FlowBar
                thin
                total={taken}
                format={(n) => unitLabel(n, row.unit)}
                segments={[
                  { key: 'used', label: 'Used', value: Number(row.used), color: 'bg-brand' },
                  { key: 'left', label: 'Left over', value: Number(row.returned), color: 'bg-success' },
                  { key: 'damaged', label: 'Damaged', value: damaged, color: 'bg-danger' },
                ]}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function Balance({ rows, quiet }: { rows: StoreRow[]; quiet: number }) {
  if (rows.length === 0) {
    return (
      <p className="px-5 py-8 text-center text-sm text-ink-muted">
        {quiet > 0 ? 'Nothing came in or went out of the store in this period.' : 'No dry stock items yet.'}
      </p>
    )
  }

  const num = 'px-3 py-3 text-right tabular-nums whitespace-nowrap'

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[44rem] text-sm">
        <thead>
          <tr className="text-xs text-ink-muted">
            <th className="px-5 py-2.5 text-left font-medium">Item</th>
            <th className="px-3 py-2.5 text-right font-medium">Start</th>
            <th className="px-3 py-2.5 text-right font-medium">In</th>
            <th className="px-3 py-2.5 text-right font-medium">Out</th>
            <th className="px-5 py-2.5 text-right font-medium">End</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => {
            const into = Number(row.received) + Number(row.returned)
            const out = Number(row.taken) + Number(row.damaged)
            const extras = [
              Number(row.counted) !== 0 ? `count ${Number(row.counted) > 0 ? '+' : ''}${qty(row.counted)}` : null,
              Number(row.corrections) !== 0 ? `corrections ${Number(row.corrections) > 0 ? '+' : ''}${qty(row.corrections)}` : null,
            ].filter(Boolean)
            return (
              <tr key={row.item} className="align-top">
                <td className="px-5 py-3">
                  <p className="font-medium text-ink">
                    {row.item}
                    {row.is_low ? (
                      <Badge tone="warn" className="ml-2">
                        Low
                      </Badge>
                    ) : null}
                  </p>
                  {extras.length > 0 ? <p className="text-xs text-ink-muted">{extras.join(' · ')}</p> : null}
                </td>
                {row.tracked ? (
                  <>
                    <td className={cn(num, 'text-ink-muted')}>{unitLabel(row.opening, row.unit)}</td>
                    <td className={cn(num, into > 0 ? 'text-success' : 'text-ink-faint')}>
                      {into > 0 ? `+${qty(into)}` : '—'}
                      {Number(row.returned) > 0 ? <span className="block text-[11px] text-ink-muted">{qty(row.returned)} put back</span> : null}
                    </td>
                    <td className={cn(num, out > 0 ? 'text-danger' : 'text-ink-faint')}>
                      {out > 0 ? `−${qty(out)}` : '—'}
                      {Number(row.damaged) > 0 ? <span className="block text-[11px] text-ink-muted">{qty(row.damaged)} damaged</span> : null}
                    </td>
                    <td className="px-5 py-3 text-right font-semibold tabular-nums whitespace-nowrap text-ink">{unitLabel(row.closing, row.unit)}</td>
                  </>
                ) : (
                  <td colSpan={4} className="px-5 py-3 text-right text-xs text-ink-muted">
                    Not tracked{Number(row.taken) > 0 ? ` · ${unitLabel(row.taken, row.unit)} taken` : ''}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

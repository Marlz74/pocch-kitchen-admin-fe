import { useEffect, useState } from 'react'
import { ChefHat, CornerDownLeft, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { downloadStoreReport, fetchStoreReport, qty, share, type ReportSection, type StoreReport } from '../../api/store'
import { rangeBounds } from '../../lib/dateRange'
import { errorMessage } from '../../lib/errors'
import { nameList } from '../../lib/lists'
import { StatCard } from '../patterns/StatCard'
import { DateRangeFilter, type DateRangeValue } from '../ui'
import { DownloadMenu } from './report/DownloadMenu'
import { DryStockReport } from './report/DryStockReport'
import { HIGH_RETURN } from './report/MadeCard'
import { MadeSection } from './report/MadeSection'

export type StoreGoTo = (tab: 'production' | 'stock', filter: 'open' | 'low', range?: DateRangeValue) => void

function periodLabel(from: string, to: string): string {
  const day = (iso: string, withWeekday: boolean) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString('en-NG', {
      ...(withWeekday ? { weekday: 'short' } : {}),
      day: 'numeric',
      month: 'short',
    })
  return from === to ? day(from, true) : `${day(from, false)} – ${day(to, false)}`
}

/** What the kitchen produced and where it went, then how the dry stock was used. */
export function ReportsTab({ kitchenUuid, onGoTo }: { kitchenUuid: string; onGoTo: StoreGoTo }) {
  const [range, setRange] = useState<DateRangeValue>({ preset: 'today' })
  const [report, setReport] = useState<StoreReport | null>(null)
  const [madeExpanded, setMadeExpanded] = useState(false)
  const { from, to } = rangeBounds(range)

  useEffect(() => {
    let active = true
    fetchStoreReport(kitchenUuid, from, to)
      .then((result) => {
        if (active) setReport(result)
      })
      .catch((error) => toast.error('Could not load the report', { description: errorMessage(error, 'Try again.') }))
    return () => {
      active = false
    }
  }, [kitchenUuid, from, to])

  async function download(sections: ReportSection[]) {
    try {
      for (const section of sections) await downloadStoreReport(kitchenUuid, section, from, to)
    } catch (error) {
      toast.error('Download failed', { description: errorMessage(error, 'Try again.') })
    }
  }

  const fresh = report && report.from === from && report.to === to ? report : null
  const made = fresh?.production ?? []
  const totalMade = made.reduce((sum, row) => sum + Number(row.produced), 0)
  const totalSent = made.reduce((sum, row) => sum + Number(row.sent), 0)
  const totalBack = made.reduce((sum, row) => sum + Number(row.returned), 0)
  const sentShare = share(totalSent, totalMade)
  const backShare = share(totalBack, totalSent)
  const highReturns = made
    .filter((row) => (share(row.returned, row.sent) ?? 0) >= HIGH_RETURN)
    .sort((a, b) => (share(b.returned, b.sent) ?? 0) - (share(a.returned, a.sent) ?? 0))

  // Those items sit first in the list below; open it and scroll there.
  function showHighReturns() {
    setMadeExpanded(true)
    requestAnimationFrame(() => document.getElementById('report-made')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const label = periodLabel(from, to)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-ink-faint uppercase">Report for</p>
          <h2 className="text-xl font-semibold tracking-tight text-ink">{label}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DateRangeFilter
            value={range}
            onChange={(next) => {
              setRange(next)
              setMadeExpanded(false)
            }}
          />
          <DownloadMenu onDownload={download} />
        </div>
      </div>

      {fresh && (fresh.totals.open_batches > 0 || fresh.totals.low_items > 0 || highReturns.length > 0) ? (
        <div className="flex flex-wrap items-center gap-2" aria-label="Needs attention">
          <span className="text-xs font-semibold text-ink-muted">Needs attention</span>
          {fresh.totals.open_batches > 0 ? (
            <Pill tone="info" onClick={() => onGoTo('production', 'open', range)}>
              <ChefHat className="size-3.5" aria-hidden />
              {fresh.totals.open_batches} batch{fresh.totals.open_batches === 1 ? '' : 'es'} still cooking
            </Pill>
          ) : null}
          {fresh.totals.low_items > 0 ? (
            <Pill tone="warn" onClick={() => onGoTo('stock', 'low')}>
              <TriangleAlert className="size-3.5" aria-hidden />
              {fresh.totals.low_items} item{fresh.totals.low_items === 1 ? '' : 's'} running low
            </Pill>
          ) : null}
          {highReturns.length >= 3 ? (
            <Pill tone="warn" onClick={showHighReturns}>
              <CornerDownLeft className="size-3.5" aria-hidden />
              {highReturns.length} items had a lot come back
            </Pill>
          ) : (
            highReturns.map((row) => (
              <Pill key={row.item} tone="warn" onClick={showHighReturns}>
                <CornerDownLeft className="size-3.5" aria-hidden />
                {row.item}: {share(row.returned, row.sent)}% came back
              </Pill>
            ))
          )}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Batches cooked"
          value={fresh ? fresh.totals.batches : '—'}
          hint={fresh && fresh.totals.open_batches > 0 ? `${fresh.totals.open_batches} still cooking` : 'Voided ones left out'}
        />
        <StatCard
          label="Things made"
          value={fresh ? made.length : '—'}
          hint={made.length > 0 ? nameList(made.map((row) => row.item)) : undefined}
        />
        <StatCard
          label="Sent out"
          value={sentShare === null ? '—' : `${sentShare}%`}
          hint={totalMade > 0 ? `${qty(totalSent)} of ${qty(totalMade)} made` : undefined}
        />
        <StatCard
          label="Came back"
          value={backShare === null ? '—' : `${backShare}%`}
          hint={totalSent > 0 ? `${qty(totalBack)} of ${qty(totalSent)} sent` : undefined}
        />
      </div>

      <MadeSection
        key={`${from}|${to}`}
        report={fresh}
        emptyLabel={range.preset === 'today' ? 'today' : 'in this period'}
        expanded={madeExpanded}
        onExpandedChange={setMadeExpanded}
      />

      {fresh ? <DryStockReport key={`${from}|${to}`} report={fresh} /> : null}
    </div>
  )
}

function Pill({ tone, onClick, children }: { tone: 'info' | 'warn'; onClick?: () => void; children: React.ReactNode }) {
  const style = tone === 'warn' ? 'border-warn/30 bg-warn-muted text-warn' : 'border-info/30 bg-info-muted text-info'
  const className = `inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${style}`
  return onClick ? (
    <button type="button" onClick={onClick} className={`${className} cursor-pointer hover:opacity-80`}>
      {children}
    </button>
  ) : (
    <span className={className}>{children}</span>
  )
}

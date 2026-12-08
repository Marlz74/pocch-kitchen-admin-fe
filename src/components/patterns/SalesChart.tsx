import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { OverviewSeriesPoint } from '../../api/overview'
import { formatNaira } from '../../lib/money'

type SalesChartProps = {
  series: OverviewSeriesPoint[]
  rangeLabel: string
}

function shortDate(iso: string) {
  const date = new Date(`${iso}T12:00:00`)
  return date.toLocaleDateString('en-NG', { month: 'short', day: 'numeric' })
}

function formatAxisNaira(kobo: number) {
  const naira = kobo / 100
  if (naira >= 1_000_000) return `₦${(naira / 1_000_000).toFixed(1)}m`
  if (naira >= 1_000) return `₦${Math.round(naira / 1_000)}k`
  return `₦${Math.round(naira)}`
}

type TooltipPayload = {
  payload?: OverviewSeriesPoint & { label: string; sales_naira: number }
}

function SalesTooltip({ active, payload }: { active?: boolean; payload?: TooltipPayload[] }) {
  if (!active || !payload?.length) return null
  const point = payload[0]?.payload
  if (!point) return null

  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2 text-xs shadow-md">
      <p className="font-medium text-ink">{point.label}</p>
      <p className="mt-1 text-ink">{formatNaira(point.sales_kobo)} sales</p>
      <p className="text-ink-muted">{point.order_count} orders</p>
    </div>
  )
}

export function SalesChart({ series, rangeLabel }: SalesChartProps) {
  const empty = series.every((point) => point.sales_kobo === 0)
  const data = series.map((point) => ({
    ...point,
    label: shortDate(point.date),
    sales_naira: point.sales_kobo / 100,
  }))

  return (
    <section className="rounded-xl border border-border bg-surface p-5 shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">Daily sales</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Total order value by day · {rangeLabel}
          </p>
        </div>
        <p className="text-xs text-ink-muted">₦</p>
      </div>

      {empty ? (
        <p className="mt-8 text-sm text-ink-muted">No sales in this range yet.</p>
      ) : (
        <div className="mt-4 h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e8e8e8" />
              <XAxis
                dataKey="label"
                tickLine={false}
                axisLine={false}
                tick={{ fill: '#737373', fontSize: 11 }}
                interval={series.length > 10 ? 'preserveStartEnd' : 0}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={48}
                tick={{ fill: '#737373', fontSize: 11 }}
                tickFormatter={(value: number) => formatAxisNaira(value * 100)}
              />
              <Tooltip
                cursor={{ fill: 'rgba(244, 60, 135, 0.08)' }}
                content={<SalesTooltip />}
              />
              <Bar
                dataKey="sales_naira"
                name="Sales"
                fill="#f43c87"
                radius={[6, 6, 0, 0]}
                maxBarSize={series.length === 1 ? 64 : 40}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}

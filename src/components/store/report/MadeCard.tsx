import { useState } from 'react'
import { Send } from 'lucide-react'
import { ShowMore } from '../../patterns/ShowMore'
import { qty, share, unitPlural, type StoreReport } from '../../../api/store'
import { cn } from '../../../lib/cn'
import { FlowBar } from './FlowBar'

type Made = StoreReport['production'][number]
type Sent = StoreReport['destinations'][number]

/** A share of returns at or above this is worth a second look. */
export const HIGH_RETURN = 30

const PLACES_LIMIT = 4

/** One thing the kitchen made: how much, and where it all went. */
export function MadeCard({ made, places }: { made: Made; places: Sent[] }) {
  const produced = Number(made.produced)
  const sent = Number(made.sent)
  const back = Number(made.returned)
  const backShare = share(back, sent)
  const [allPlaces, setAllPlaces] = useState(false)
  // Most food first, so the places that matter are never hidden.
  const ordered = [...places].sort((a, b) => Number(b.sent) - Number(a.sent))
  const shownPlaces = allPlaces ? ordered : ordered.slice(0, PLACES_LIMIT)

  return (
    <article className="rounded-2xl border border-border bg-surface p-5 shadow-sm transition-shadow hover:shadow-md">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-ink">{made.item}</h3>
          <p className="text-xs text-ink-muted">
            {made.batches} batch{made.batches === 1 ? '' : 'es'}
          </p>
        </div>
        <p className="shrink-0 text-right">
          <span className="block text-2xl font-semibold tabular-nums tracking-tight text-ink">{qty(produced)}</span>
          <span className="text-xs text-ink-muted">{produced === 1 ? made.unit : unitPlural(made.unit)} made</span>
        </p>
      </header>

      <div className="mt-4">
        <FlowBar
          total={produced}
          format={(n) => qty(n)}
          segments={[
            { key: 'kept', label: 'Kept', value: Math.max(0, sent - back), color: 'bg-brand' },
            { key: 'back', label: 'Came back', value: back, color: 'bg-warn' },
            { key: 'wasted', label: 'Wasted', value: Number(made.wasted), color: 'bg-danger' },
            { key: 'not_sent', label: 'Not sent', value: Math.max(0, Number(made.not_sent)), color: 'bg-border-strong' },
          ]}
        />
      </div>

      {places.length > 0 ? (
        <ul className="mt-4 divide-y divide-border border-t border-border">
          {shownPlaces.map((place) => {
            const placeShare = share(place.returned, place.sent)
            const high = placeShare !== null && placeShare >= HIGH_RETURN
            return (
              <li key={place.destination} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="flex min-w-0 items-center gap-2 text-ink">
                  <Send className="size-3.5 shrink-0 text-ink-faint" aria-hidden />
                  <span className="truncate">{place.destination}</span>
                </span>
                <span className="flex shrink-0 items-center gap-3 tabular-nums text-ink-muted">
                  <span>
                    sent <span className="font-semibold text-ink">{qty(place.sent)}</span>
                  </span>
                  <span>
                    back <span className="font-semibold text-ink">{qty(place.returned)}</span>
                    {placeShare !== null && Number(place.returned) > 0 ? (
                      <span className={cn('ml-1 rounded-full px-1.5 py-0.5 text-[11px] font-semibold', high ? 'bg-warn-muted text-warn' : 'text-ink-muted')}>
                        {placeShare}%
                      </span>
                    ) : null}
                  </span>
                </span>
              </li>
            )
          })}
          {places.length > PLACES_LIMIT ? (
            <li className="pt-2">
              <ShowMore total={places.length} limit={PLACES_LIMIT} expanded={allPlaces} onToggle={() => setAllPlaces((v) => !v)} noun="places" className="-ml-3" />
            </li>
          ) : null}
        </ul>
      ) : (
        <p className="mt-4 border-t border-border pt-3 text-xs text-ink-muted">Not sent anywhere yet.</p>
      )}

      {backShare !== null && backShare >= HIGH_RETURN ? (
        <p className="mt-3 rounded-lg bg-warn-muted px-3 py-2 text-xs text-warn">
          {backShare}% of what was sent came back.
        </p>
      ) : null}
    </article>
  )
}

import { useState } from 'react'
import { EmptyState } from '../components/patterns/EmptyState'
import { PageHeader } from '../components/patterns/PageHeader'
import { DryStockTab } from '../components/store/DryStockTab'
import { ListsTab } from '../components/store/ListsTab'
import { ProductionTab } from '../components/store/ProductionTab'
import { ReportsTab, type StoreGoTo } from '../components/store/ReportsTab'
import type { DateRangeValue } from '../components/ui'
import { useMe } from '../context/Me'
import { useWorkspaceScope } from '../context/WorkspaceScope'
import { cn } from '../lib/cn'

type Tab = 'production' | 'stock' | 'reports' | 'lists'

/**
 * The kitchen store: dry stock in the store, production batches (what was
 * taken, what it made, where it went), reports, and the kitchen's lists.
 */
export function KitchenStorePage() {
  const { kitchenUuid, kitchenLabel } = useWorkspaceScope()
  const { hasPermission } = useMe()
  const canManage = hasPermission('store.manage')
  const canProduce = hasPermission('store.production')
  const [tab, setTab] = useState<Tab>('production')
  // A filter picked from the reports' attention strip, applied when its tab opens.
  const [jump, setJump] = useState<{ filter: 'open' | 'low' | null; range?: DateRangeValue; key: number }>({
    filter: null,
    key: 0,
  })

  const openTab = (next: Tab) => {
    setTab(next)
    setJump((current) => ({ filter: null, key: current.key }))
  }
  const goTo: StoreGoTo = (next, filter, range) => {
    setTab(next)
    setJump((current) => ({ filter, range, key: current.key + 1 }))
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'production', label: 'Production' },
    { id: 'stock', label: 'Dry stock' },
    { id: 'reports', label: 'Reports' },
    ...(canManage ? [{ id: 'lists' as const, label: 'Lists' }] : []),
  ]

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Kitchen store"
        description={`${kitchenLabel}: dry stock taken from the store, what it was cooked into, and where it went.`}
      />

      {!kitchenUuid ? (
        <EmptyState title="No kitchen chosen" description="Pick a kitchen at the top of the page." />
      ) : (
        <>
          <div role="tablist" aria-label="Kitchen store" className="inline-flex rounded-full border border-border bg-surface p-1 shadow-sm">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => openTab(item.id)}
                className={cn(
                  'cursor-pointer rounded-full px-4 py-2 text-sm font-semibold transition',
                  tab === item.id ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink',
                )}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'production' ? (
            <ProductionTab
              key={`production-${jump.key}`}
              kitchenUuid={kitchenUuid}
              canProduce={canProduce}
              canManage={canManage}
              initialStatus={jump.filter === 'open' ? 'open' : 'all'}
              initialRange={jump.range}
            />
          ) : null}
          {tab === 'stock' ? <DryStockTab
              key={`stock-${jump.key}`}
              kitchenUuid={kitchenUuid}
              canManage={canManage}
              initialLowOnly={jump.filter === 'low'}
            /> : null}
          {tab === 'reports' ? <ReportsTab kitchenUuid={kitchenUuid} onGoTo={goTo} /> : null}
          {tab === 'lists' && canManage ? <ListsTab kitchenUuid={kitchenUuid} /> : null}
        </>
      )}
    </div>
  )
}

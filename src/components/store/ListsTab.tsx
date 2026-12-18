import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { toast } from 'sonner'
import {
  OUTPUT_UNITS,
  createStoreListEntry,
  fetchStoreList,
  unitPlural,
  updateStoreListEntry,
  type StoreList,
  type StoreListEntry,
} from '../../api/store'
import { errorMessage } from '../../lib/errors'
import { matchesSearch } from '../../lib/lists'
import { SearchBox } from '../patterns/SearchBox'
import { ShowMore } from '../patterns/ShowMore'
import { ConfirmDialog } from '../patterns/ConfirmDialog'
import { FormField } from '../patterns/FormField'
import { Badge, Button, Input, Select } from '../ui'

/** The kitchen's two lists: what it makes, and where food is sent. */
export function ListsTab({ kitchenUuid }: { kitchenUuid: string }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <ListCard
        kitchenUuid={kitchenUuid}
        list="processed-items"
        title="What the kitchen makes"
        hint="Jollof rice (portions), Chicken (cuts), Moi moi (pieces)…"
        withUnit
      />
      <ListCard kitchenUuid={kitchenUuid} list="destinations" title="Where food is sent" hint="Coffee shop, Wards, Events…" />
    </div>
  )
}

const LIST_LIMIT = 12

function ListCard({
  kitchenUuid,
  list,
  title,
  hint,
  withUnit,
}: {
  kitchenUuid: string
  list: StoreList
  title: string
  hint: string
  withUnit?: boolean
}) {
  const [rows, setRows] = useState<StoreListEntry[]>([])
  const [reload, setReload] = useState(0)
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('portion')
  const [busy, setBusy] = useState(false)
  const [renaming, setRenaming] = useState<StoreListEntry | null>(null)
  const [newName, setNewName] = useState('')
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState(false)

  // In-use entries first, retired ones at the bottom.
  const ordered = [...rows].sort((a, b) => Number(b.is_active) - Number(a.is_active))
  const found = ordered.filter((row) => matchesSearch(row.name, search))
  const shown = expanded || search ? found : found.slice(0, LIST_LIMIT)

  useEffect(() => {
    let active = true
    fetchStoreList(kitchenUuid, list)
      .then((result) => {
        if (active) setRows(result)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [kitchenUuid, list, reload])

  async function act(work: () => Promise<unknown>, done: string) {
    setBusy(true)
    try {
      await work()
      toast.success(done)
      setReload((n) => n + 1)
      return true
    } catch (error) {
      toast.error('Not saved', { description: errorMessage(error, 'Try again.') })
      return false
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-xl border border-border bg-surface p-5 shadow-md">
      <h2 className="text-sm font-semibold text-ink">{title}</h2>
      <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>

      <div className="mt-4 flex flex-wrap items-end gap-2">
        <div className="min-w-40 flex-1">
          <FormField label="Name" htmlFor={`${list}-name`}>
            <Input id={`${list}-name`} value={name} onChange={(e) => setName(e.target.value)} className="h-10 rounded-xl" />
          </FormField>
        </div>
        {withUnit ? (
          <div className="w-36">
            <Select label="Counted in" value={unit} options={OUTPUT_UNITS.map((u) => ({ value: u, label: unitPlural(u) }))} onChange={setUnit} fullWidth />
          </div>
        ) : null}
        <Button
          type="button"
          className="h-10 rounded-xl"
          disabled={busy || !name.trim()}
          onClick={() =>
            void act(() => createStoreListEntry(kitchenUuid, list, { name: name.trim(), unit: withUnit ? unit : undefined }), `${name.trim()} added`).then(
              (ok) => ok && setName(''),
            )
          }
        >
          <Plus className="size-4" aria-hidden />
          Add
        </Button>
      </div>

      {rows.length > LIST_LIMIT ? (
        <SearchBox value={search} onChange={setSearch} placeholder={`Find in ${title.toLowerCase()}…`} className="mt-4" />
      ) : null}

      <ul className="mt-4 divide-y divide-border rounded-xl border border-border">
        {rows.length === 0 ? <li className="px-3 py-4 text-sm text-ink-muted">Nothing yet.</li> : null}
        {rows.length > 0 && found.length === 0 ? (
          <li className="px-3 py-4 text-sm text-ink-muted">Nothing matches “{search.trim()}”.</li>
        ) : null}
        {shown.map((row) => (
          <li key={row.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
            <span className={row.is_active ? 'text-ink' : 'text-ink-faint line-through'}>
              {row.name}
              {row.unit ? <span className="ml-1.5 text-xs text-ink-muted">({unitPlural(row.unit)})</span> : null}
              {!row.is_active ? (
                <Badge tone="neutral" className="ml-2">
                  Retired
                </Badge>
              ) : null}
            </span>
            <span className="flex gap-1">
              <Button
                type="button"
                variant="ghost"
                className="h-8 rounded-lg px-2 text-xs"
                disabled={busy}
                onClick={() => {
                  setRenaming(row)
                  setNewName(row.name)
                }}
              >
                Rename
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="h-8 rounded-lg px-2 text-xs"
                disabled={busy}
                onClick={() =>
                  void act(
                    () => updateStoreListEntry(list, row.id, { is_active: !row.is_active }),
                    row.is_active ? `${row.name} retired` : `${row.name} back in use`,
                  )
                }
              >
                {row.is_active ? 'Retire' : 'Bring back'}
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {!search ? (
        <ShowMore total={found.length} limit={LIST_LIMIT} expanded={expanded} onToggle={() => setExpanded((v) => !v)} noun="entries" className="mt-2" />
      ) : null}
      <p className="mt-2 text-[11px] text-ink-faint">Retired entries stay in old batches and reports; they just can't be picked any more.</p>

      <ConfirmDialog
        open={Boolean(renaming)}
        title={`Rename ${renaming?.name ?? ''}`}
        description="Old batches and reports show the new name."
        confirmLabel="Save"
        busy={busy}
        confirmDisabled={!newName.trim()}
        onConfirm={() =>
          renaming &&
          void act(() => updateStoreListEntry(list, renaming.id, { name: newName.trim() }), 'Renamed').then((ok) => ok && setRenaming(null))
        }
        onCancel={() => setRenaming(null)}
      >
        <Input value={newName} onChange={(e) => setNewName(e.target.value)} className="h-10 rounded-xl" aria-label="New name" autoFocus />
      </ConfirmDialog>
    </section>
  )
}

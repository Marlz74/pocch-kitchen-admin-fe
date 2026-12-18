import { useEffect, useState } from 'react'
import { CheckCircle2, CornerDownLeft, Plus, RotateCcw, Send, Trash2, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  OUTPUT_UNITS,
  RETURN_REASONS,
  batchAction,
  createProcessedItem,
  fetchBatch,
  fetchStoreItems,
  fetchStoreList,
  qty,
  unitLabel,
  unitPlural,
  BATCH_STATUS as STATUS_LABEL,
  type BatchDispatch,
  type BatchInput,
  type BatchOutput,
  type ProductionBatch,
  type StoreItem,
  type StoreListEntry,
} from '../../api/store'
import { cn } from '../../lib/cn'
import { errorMessage } from '../../lib/errors'
import { ConfirmDialog } from '../patterns/ConfirmDialog'
import { Drawer } from '../patterns/Drawer'
import { FormField } from '../patterns/FormField'
import { Badge, Button, Input, Select } from '../ui'

/** What the cook types. Left over is worked out: taken − used − damaged. */
type Draft = { used: string; damaged: string; remark: string }

const milli = (value: string | number | null | undefined) => Math.round(Number(value || 0) * 1000)

function draftFrom(input: BatchInput): Draft {
  const show = (v: string) => (Number(v) === 0 ? '' : String(Number(v)))
  return { used: show(input.used), damaged: show(input.damaged), remark: input.remark ?? '' }
}

/**
 * One production batch: the dry stock it took, what it made, where that
 * went, and closing it off. Every change is saved straight away.
 */
export function BatchDrawer({
  batchId,
  kitchenUuid,
  canProduce,
  canManage,
  onClose,
  onChanged,
}: {
  batchId: string | null
  kitchenUuid: string
  canProduce: boolean
  canManage: boolean
  onClose: () => void
  onChanged: () => void
}) {
  const [batch, setBatch] = useState<ProductionBatch | null>(null)
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [busy, setBusy] = useState(false)
  const [storeItems, setStoreItems] = useState<StoreItem[]>([])
  const [processed, setProcessed] = useState<StoreListEntry[]>([])
  const [destinations, setDestinations] = useState<StoreListEntry[]>([])
  const [confirm, setConfirm] = useState<'close' | 'reopen' | 'void' | null>(null)
  const [voidReason, setVoidReason] = useState('')
  const [returning, setReturning] = useState<{ output: BatchOutput; dispatch: BatchDispatch } | null>(null)

  /** Keep what someone has typed for lines that are still there. */
  function show(next: ProductionBatch) {
    setBatch(next)
    setDrafts((current) => {
      const merged: Record<string, Draft> = {}
      for (const input of next.inputs ?? []) merged[input.id] = current[input.id] ?? draftFrom(input)
      return merged
    })
  }

  useEffect(() => {
    if (!batchId) return
    let active = true
    fetchBatch(batchId)
      .then((next) => {
        if (!active) return
        setBatch(next)
        setDrafts(Object.fromEntries((next.inputs ?? []).map((input) => [input.id, draftFrom(input)])))
      })
      .catch((error) => toast.error('Could not open the batch', { description: errorMessage(error, 'Try again.') }))
    return () => {
      active = false
    }
  }, [batchId])

  useEffect(() => {
    if (!batchId || !canProduce) return
    let active = true
    Promise.all([
      fetchStoreItems({ kitchenUuid, activeOnly: true, perPage: 100 }),
      fetchStoreList(kitchenUuid, 'processed-items', true),
      fetchStoreList(kitchenUuid, 'destinations', true),
    ])
      .then(([items, made, places]) => {
        if (!active) return
        setStoreItems(items.items)
        setProcessed(made)
        setDestinations(places)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [batchId, kitchenUuid, canProduce])

  async function run(work: () => Promise<ProductionBatch>, success?: string) {
    setBusy(true)
    try {
      const next = await work()
      show(next)
      onChanged()
      if (success) toast.success(success)
      return true
    } catch (error) {
      toast.error('Not saved', { description: errorMessage(error, 'Try again.') })
      return false
    } finally {
      setBusy(false)
    }
  }

  const open = batch?.status === 'open'
  const editable = open && canProduce
  const inputs = batch?.inputs ?? []
  const outputs = batch?.outputs ?? []

  /** Left over, in thousandths: whatever wasn't used or damaged goes back to the store. */
  const leftovers = inputs.map((input) => {
    const d = drafts[input.id] ?? draftFrom(input)
    return milli(input.taken) - milli(d.used) - milli(d.damaged)
  })
  const allAccounted = inputs.length > 0 && leftovers.every((left) => left >= 0)
  const leftoverOf = (index: number) => Math.max(0, leftovers[index]) / 1000

  async function saveDraft(input: BatchInput) {
    const d = drafts[input.id]
    if (!d || !batch) return
    const same = draftFrom(input)
    if (d.used === same.used && d.damaged === same.damaged && d.remark === same.remark) return
    const left = milli(input.taken) - milli(d.used) - milli(d.damaged)
    if (left < 0) return // shown on the line; nothing to save until it adds up
    await run(() =>
      batchAction('patch', `${batch.id}/inputs/${input.id}`, {
        used: Number(d.used || 0),
        returned: left / 1000,
        damaged: Number(d.damaged || 0),
        remark: d.remark.trim() || null,
      }),
    )
  }

  async function closeBatch() {
    if (!batch) return
    const ok = await run(
      () =>
        batchAction('post', `${batch.id}/close`, {
          inputs: inputs.map((input, index) => {
            const d = drafts[input.id] ?? draftFrom(input)
            return {
              uuid: input.id,
              used: Number(d.used || 0),
              returned: leftoverOf(index),
              damaged: Number(d.damaged || 0),
              remark: d.remark.trim() || null,
            }
          }),
        }),
      'Batch closed. Leftovers are back in the store.',
    )
    if (ok) setConfirm(null)
  }

  return (
    <Drawer
      open={Boolean(batchId)}
      title={batch ? `${batch.number} · ${batch.title}` : 'Batch'}
      description={
        batch
          ? `Cooked ${new Date(`${batch.cooked_on}T12:00:00`).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short' })}${batch.opened_by ? ` · started by ${batch.opened_by}` : ''}`
          : undefined
      }
      widthClassName="max-w-3xl"
      onClose={onClose}
    >
      {!batch ? (
        <p className="text-sm text-ink-muted">Loading…</p>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_LABEL[batch.status].tone}>{STATUS_LABEL[batch.status].label}</Badge>
            {batch.status === 'closed' && batch.closed_by ? (
              <span className="text-xs text-ink-muted">Closed by {batch.closed_by}</span>
            ) : null}
            {batch.status === 'voided' ? (
              <span className="text-xs text-ink-muted">
                Voided{batch.voided_by ? ` by ${batch.voided_by}` : ''}: {batch.void_reason}
              </span>
            ) : null}
            {batch.notes ? <p className="w-full text-sm text-ink-muted">{batch.notes}</p> : null}
          </div>

          {/* 1. Dry stock */}
          <section>
            <h3 className="text-sm font-semibold text-ink">1. Dry stock taken from the store</h3>
            <p className="mt-0.5 text-xs text-ink-muted">
              After cooking, enter how much was used and how much was damaged. The rest is left over and goes back to the store.
            </p>
            {inputs.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-border px-3 py-4 text-sm text-ink-muted">Nothing taken yet.</p>
            ) : (
              <div className="mt-3 overflow-x-auto rounded-xl border border-border">
                <table className="w-full min-w-[40rem] text-sm">
                  <thead className="bg-canvas text-left text-xs text-ink-muted">
                    <tr>
                      <th className="px-3 py-2 font-medium">Item</th>
                      <th className="px-3 py-2 font-medium">Taken</th>
                      <th className="px-3 py-2 font-medium">Used</th>
                      <th className="px-3 py-2 font-medium">Damaged</th>
                      <th className="px-3 py-2 font-medium">Remark</th>
                      <th className="px-3 py-2 font-medium whitespace-nowrap">Left over</th>
                      <th className="w-8" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {inputs.map((input, index) => {
                      const d = drafts[input.id] ?? draftFrom(input)
                      const left = leftovers[index]
                      const field = (key: keyof Draft) =>
                        editable ? (
                          <Input
                            type={key === 'remark' ? 'text' : 'number'}
                            min={0}
                            step="any"
                            value={d[key]}
                            placeholder={key === 'remark' ? '' : '0'}
                            onChange={(e) => setDrafts((cur) => ({ ...cur, [input.id]: { ...d, [key]: e.target.value } }))}
                            onBlur={() => void saveDraft(input)}
                            className={cn('h-8 rounded-lg', key === 'remark' ? 'w-36' : 'w-20')}
                            aria-label={`${key} for ${input.item}`}
                          />
                        ) : key === 'remark' ? (
                          <span className="text-ink-muted">{input.remark || '—'}</span>
                        ) : (
                          <span className="tabular-nums">{qty(input[key])}</span>
                        )
                      return (
                        <tr key={input.id}>
                          <td className="px-3 py-2">
                            <p className="font-medium text-ink">{input.item}</p>
                            {left < 0 ? (
                              <p className="text-[11px] text-danger">
                                Used + damaged is {qty(-left / 1000)} {input.unit} more than taken
                              </p>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 tabular-nums whitespace-nowrap">
                            {qty(input.taken)} {input.unit}
                          </td>
                          <td className="px-3 py-2">{field('used')}</td>
                          <td className="px-3 py-2">{field('damaged')}</td>
                          <td className="px-3 py-2">{field('remark')}</td>
                          <td
                            className={cn(
                              'px-3 py-2 tabular-nums whitespace-nowrap',
                              left < 0 ? 'text-danger' : 'font-medium text-ink',
                            )}
                            title="Worked out: taken − used − damaged. Goes back to the store when the batch closes."
                          >
                            {editable ? (left < 0 ? '—' : `${qty(left / 1000)} ${input.unit}`) : `${qty(input.returned)} ${input.unit}`}
                          </td>
                          <td className="px-1">
                            {editable ? (
                              <button
                                type="button"
                                className="rounded-lg p-1.5 text-ink-muted hover:bg-danger-muted hover:text-danger"
                                aria-label={`Put ${input.item} back in the store`}
                                title="Put it all back in the store"
                                disabled={busy}
                                onClick={() => void run(() => batchAction('delete', `${batch.id}/inputs/${input.id}`), `${input.item} put back`)}
                              >
                                <Trash2 className="size-4" aria-hidden />
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {editable ? (
              <AddLine
                busy={busy}
                pickLabel="Dry stock"
                amountLabel="Taken"
                options={storeItems.map((item) => ({
                  value: item.id,
                  label: item.track_balance ? `${item.name} (${qty(item.on_hand)} ${item.unit} in store)` : `${item.name} (${item.unit})`,
                }))}
                emptyHint="No dry stock items yet. A store keeper adds them on the Dry stock tab."
                buttonLabel="Take from store"
                onAdd={(id, amount) => run(() => batchAction('post', `${batch.id}/inputs`, { store_item_uuid: id, taken: amount }))}
              />
            ) : null}
          </section>

          {/* 2. Output and where it went */}
          <section>
            <h3 className="text-sm font-semibold text-ink">2. What it made, and where it went</h3>
            <div className="mt-3 space-y-3">
              {outputs.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border px-3 py-4 text-sm text-ink-muted">No output recorded yet.</p>
              ) : (
                outputs.map((output) => (
                  <OutputCard
                    key={output.id}
                    batch={batch}
                    output={output}
                    editable={editable}
                    canRecordReturns={canProduce && batch.status !== 'voided'}
                    destinations={destinations}
                    busy={busy}
                    run={run}
                    onReturn={(dispatch) => setReturning({ output, dispatch })}
                  />
                ))
              )}
            </div>
            {editable ? (
              <OutputAdder
                busy={busy}
                options={processed.filter((p) => !outputs.some((o) => o.processed_item_id === p.id))}
                onAdd={(id, amount) => run(() => batchAction('post', `${batch.id}/outputs`, { processed_item_uuid: id, produced: amount }))}
                onCreate={async (name, unit, amount) => {
                  try {
                    const created = await createProcessedItem(kitchenUuid, { name, unit })
                    setProcessed((cur) => [...cur, created])
                    return run(
                      () => batchAction('post', `${batch.id}/outputs`, { processed_item_uuid: created.id, produced: amount }),
                      `${name} added`,
                    )
                  } catch (error) {
                    toast.error('Not saved', { description: errorMessage(error, 'Try again.') })
                    return false
                  }
                }}
              />
            ) : null}
          </section>

          {/* 3. Close / reopen / void */}
          <section className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
            {editable ? (
              <Button type="button" className="rounded-xl" disabled={busy || !allAccounted} onClick={() => setConfirm('close')}>
                <CheckCircle2 className="size-4" aria-hidden />
                Close batch
              </Button>
            ) : null}
            {editable && !allAccounted ? (
              <p className="text-xs text-ink-muted">
                {inputs.length === 0 ? 'Take some dry stock first.' : 'Used + damaged is more than was taken on a line. Fix it to close.'}
              </p>
            ) : null}
            {canManage && batch.status === 'closed' ? (
              <Button
                type="button"
                variant="secondary"
                className="rounded-xl border-brand/40 text-brand hover:bg-brand-muted"
                disabled={busy}
                onClick={() => setConfirm('reopen')}
              >
                <RotateCcw className="size-4" aria-hidden />
                Reopen
              </Button>
            ) : null}
            {canManage && batch.status !== 'voided' ? (
              <Button type="button" variant="ghost" className="ml-auto rounded-xl text-danger" disabled={busy} onClick={() => setConfirm('void')}>
                <X className="size-4" aria-hidden />
                Void batch
              </Button>
            ) : null}
          </section>
        </div>
      )}

      <ConfirmDialog
        open={confirm === 'close'}
        title="Close this batch?"
        description={
          <>
            {inputs.some((_, index) => leftovers[index] > 0) ? (
              <>
                Going back to the store:{' '}
                {inputs
                  .map((input, index) => (leftovers[index] > 0 ? `${qty(leftovers[index] / 1000)} ${input.unit} ${input.item}` : null))
                  .filter(Boolean)
                  .join(', ')}
                .{' '}
              </>
            ) : (
              'Nothing left over: everything taken was used or damaged. '
            )}
            After closing, only a store keeper can reopen it; returns can still be recorded.
          </>
        }
        confirmLabel="Close batch"
        busy={busy}
        onConfirm={() => void closeBatch()}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'reopen'}
        title="Reopen this batch?"
        description="The leftovers that went back to the store come out again until it's closed again."
        confirmLabel="Reopen"
        busy={busy}
        onConfirm={() =>
          void run(() => batchAction('post', `${batch?.id}/reopen`), 'Batch reopened').then((ok) => ok && setConfirm(null))
        }
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'void'}
        title="Void this batch?"
        description="For a batch entered by mistake. Everything it took goes back into the store. The record stays, marked Voided."
        confirmLabel="Void batch"
        tone="danger"
        busy={busy}
        confirmDisabled={voidReason.trim().length < 3}
        onConfirm={() =>
          void run(() => batchAction('post', `${batch?.id}/void`, { reason: voidReason.trim() }), 'Batch voided').then((ok) => {
            if (ok) {
              setConfirm(null)
              setVoidReason('')
            }
          })
        }
        onCancel={() => setConfirm(null)}
      >
        <FormField label="Why?" htmlFor="void-reason" required>
          <Input id="void-reason" value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="e.g. Entered twice" className="h-10 rounded-xl" />
        </FormField>
      </ConfirmDialog>

      {returning && batch ? (
        <ReturnDialog
          output={returning.output}
          dispatch={returning.dispatch}
          busy={busy}
          onCancel={() => setReturning(null)}
          onSave={(payload) =>
            void run(() => batchAction('post', `${batch.id}/dispatches/${returning.dispatch.id}/return`, payload), 'Return recorded').then(
              (ok) => ok && setReturning(null),
            )
          }
        />
      ) : null}
    </Drawer>
  )
}

function OutputCard({
  batch,
  output,
  editable,
  canRecordReturns,
  destinations,
  busy,
  run,
  onReturn,
}: {
  batch: ProductionBatch
  output: BatchOutput
  editable: boolean
  canRecordReturns: boolean
  destinations: StoreListEntry[]
  busy: boolean
  run: (work: () => Promise<ProductionBatch>, success?: string) => Promise<boolean>
  onReturn: (dispatch: BatchDispatch) => void
}) {
  const [wasted, setWasted] = useState(Number(output.wasted) ? String(Number(output.wasted)) : '')
  const notSent = Number(output.not_sent)

  return (
    <div className="rounded-xl border border-border p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-ink">
            {output.item}: {unitLabel(output.produced, output.unit)}
          </p>
          <p className="text-xs text-ink-muted">
            Sent {qty(output.sent)} · came back {qty(output.returned)} · not sent {qty(output.not_sent)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {canRecordReturns ? (
            <label className="flex items-center gap-1.5 text-xs text-ink-muted">
              Wasted
              <Input
                type="number"
                min={0}
                step="any"
                value={wasted}
                placeholder="0"
                onChange={(e) => setWasted(e.target.value)}
                onBlur={() => {
                  if (milli(wasted) !== milli(output.wasted)) {
                    void run(() => batchAction('patch', `${batch.id}/outputs/${output.id}`, { wasted: Number(wasted || 0) }))
                  }
                }}
                className="h-8 w-20 rounded-lg"
              />
            </label>
          ) : Number(output.wasted) ? (
            <span className="text-xs text-ink-muted">Wasted {qty(output.wasted)}</span>
          ) : null}
          {editable && output.dispatches.length === 0 ? (
            <button
              type="button"
              className="rounded-lg p-1.5 text-ink-muted hover:bg-danger-muted hover:text-danger"
              aria-label={`Remove ${output.item}`}
              disabled={busy}
              onClick={() => void run(() => batchAction('delete', `${batch.id}/outputs/${output.id}`))}
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
      </div>

      {output.dispatches.length > 0 ? (
        <ul className="mt-3 divide-y divide-border rounded-lg border border-border text-sm">
          {output.dispatches.map((dispatch) => (
            <li key={dispatch.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span className="text-ink">
                <Send className="mr-1.5 inline size-3.5 text-ink-faint" aria-hidden />
                {dispatch.destination}: <span className="font-medium tabular-nums">{qty(dispatch.sent)}</span>
                {Number(dispatch.returned) > 0 ? (
                  <span className="ml-2 text-xs text-warn">
                    {qty(dispatch.returned)} came back
                    {dispatch.return_reason ? ` (${RETURN_REASONS.find((r) => r.value === dispatch.return_reason)?.label ?? dispatch.return_reason})` : ''}
                  </span>
                ) : null}
              </span>
              <span className="flex items-center gap-1">
                {canRecordReturns ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-7 rounded-lg px-2 text-xs font-semibold text-brand hover:text-brand-hover"
                    disabled={busy}
                    onClick={() => onReturn(dispatch)}
                  >
                    <CornerDownLeft className="size-3.5" aria-hidden />
                    {Number(dispatch.returned) > 0 ? 'Change return' : 'Came back'}
                  </Button>
                ) : null}
                {editable ? (
                  <button
                    type="button"
                    className="rounded-lg p-1 text-ink-muted hover:bg-danger-muted hover:text-danger"
                    aria-label={`Remove what was sent to ${dispatch.destination}`}
                    disabled={busy}
                    onClick={() => void run(() => batchAction('delete', `${batch.id}/dispatches/${dispatch.id}`))}
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {editable && notSent > 0 ? (
        <AddLine
          busy={busy}
          compact
          pickLabel="Sent to"
          amountLabel={`How many (${qty(notSent)} left)`}
          options={destinations.map((d) => ({ value: d.id, label: d.name }))}
          emptyHint="No destinations yet. A store keeper adds them on the Lists tab."
          buttonLabel="Send"
          onAdd={(id, amount) =>
            run(() => batchAction('post', `${batch.id}/outputs/${output.id}/dispatches`, { destination_uuid: id, sent: amount }))
          }
        />
      ) : null}
    </div>
  )
}

/**
 * Record what the batch made: pick it from the kitchen's list, or add
 * something new right here (it joins the list for next time).
 */
function OutputAdder({
  options,
  busy,
  onAdd,
  onCreate,
}: {
  options: StoreListEntry[]
  busy: boolean
  onAdd: (id: string, amount: number) => Promise<boolean>
  onCreate: (name: string, unit: string, amount: number) => Promise<boolean>
}) {
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [unit, setUnit] = useState('portion')
  const [amount, setAmount] = useState('')
  const isNew = creating || options.length === 0
  const valid = name.trim() !== '' && Number(amount) > 0

  if (!isNew) {
    return (
      <div>
        <AddLine
          busy={busy}
          pickLabel="Made"
          amountLabel="How many"
          options={options.map((p) => ({ value: p.id, label: `${p.name} (${unitPlural(p.unit ?? 'portion')})` }))}
          emptyHint=""
          buttonLabel="Add output"
          onAdd={onAdd}
        />
        <button type="button" className="mt-2 text-xs font-semibold text-brand hover:text-brand-hover" onClick={() => setCreating(true)}>
          Not on the list? Add something new
        </button>
      </div>
    )
  }

  return (
    <div className="mt-3 rounded-xl bg-canvas/60 p-3">
      <p className="mb-2 text-xs text-ink-muted">
        {options.length === 0
          ? 'What did this batch make? Type it in; it’s saved to the list for next time.'
          : 'Something new: it’s saved to the list for next time.'}
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-44 flex-1">
          <FormField label="Made" htmlFor="new-output-name">
            <Input id="new-output-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Jollof rice" className="h-10 rounded-xl" />
          </FormField>
        </div>
        <div className="w-32">
          <Select label="Counted in" value={unit} options={OUTPUT_UNITS.map((u) => ({ value: u, label: unitPlural(u) }))} onChange={setUnit} fullWidth />
        </div>
        <div className="w-28">
          <FormField label="How many" htmlFor="new-output-qty">
            <Input id="new-output-qty" type="number" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-10 rounded-xl" />
          </FormField>
        </div>
        <Button
          type="button"
          className="h-10 rounded-xl"
          disabled={busy || !valid}
          onClick={() =>
            void onCreate(name.trim(), unit, Number(amount)).then((ok) => {
              if (ok) {
                setName('')
                setAmount('')
                setCreating(false)
              }
            })
          }
        >
          <Plus className="size-4" aria-hidden />
          Add output
        </Button>
      </div>
      {options.length > 0 ? (
        <button type="button" className="mt-2 text-xs font-semibold text-ink-muted hover:text-ink" onClick={() => setCreating(false)}>
          Pick from the list instead
        </button>
      ) : null}
    </div>
  )
}

/** Pick something from a list, type an amount, add it. */
function AddLine({
  options,
  pickLabel,
  amountLabel,
  buttonLabel,
  emptyHint,
  busy,
  compact,
  onAdd,
}: {
  options: Array<{ value: string; label: string }>
  pickLabel: string
  amountLabel: string
  buttonLabel: string
  emptyHint: string
  busy: boolean
  compact?: boolean
  onAdd: (id: string, amount: number) => Promise<boolean>
}) {
  const [picked, setPicked] = useState('')
  const [amount, setAmount] = useState('')
  const value = Number(amount)
  const valid = Boolean(picked) && options.some((o) => o.value === picked) && amount !== '' && value > 0

  if (options.length === 0) {
    return <p className="mt-2 text-xs text-ink-muted">{emptyHint}</p>
  }

  return (
    <div className={cn('flex flex-wrap items-end gap-2', compact ? 'mt-3' : 'mt-3 rounded-xl bg-canvas/60 p-3')}>
      <div className="min-w-48 flex-1">
        <Select label={pickLabel} value={picked} options={options} placeholder="Choose…" onChange={setPicked} searchable={options.length > 8} fullWidth />
      </div>
      <div className="w-32">
        <FormField label={amountLabel} htmlFor={`add-${pickLabel}`}>
          <Input id={`add-${pickLabel}`} type="number" min={0} step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-10 rounded-xl" />
        </FormField>
      </div>
      <Button
        type="button"
        className="h-10 rounded-xl"
        disabled={busy || !valid}
        onClick={() =>
          void onAdd(picked, value).then((ok) => {
            if (ok) {
              setPicked('')
              setAmount('')
            }
          })
        }
      >
        <Plus className="size-4" aria-hidden />
        {buttonLabel}
      </Button>
    </div>
  )
}

function ReturnDialog({
  output,
  dispatch,
  busy,
  onCancel,
  onSave,
}: {
  output: BatchOutput
  dispatch: BatchDispatch
  busy: boolean
  onCancel: () => void
  onSave: (payload: { returned: number; return_reason?: string; remark?: string }) => void
}) {
  const [amount, setAmount] = useState(Number(dispatch.returned) ? String(Number(dispatch.returned)) : '')
  const [reason, setReason] = useState(dispatch.return_reason ?? 'unsold')
  const [remark, setRemark] = useState(dispatch.remark ?? '')
  const value = Number(amount || 0)
  const valid = value >= 0 && milli(value) <= milli(dispatch.sent)

  return (
    <ConfirmDialog
      open
      title={`What came back from ${dispatch.destination}?`}
      description={`${unitLabel(dispatch.sent, output.unit)} of ${output.item} were sent. Enter 0 if nothing came back.`}
      confirmLabel="Save"
      busy={busy}
      confirmDisabled={!valid}
      onConfirm={() => onSave({ returned: value, return_reason: value > 0 ? reason : undefined, remark: remark.trim() || undefined })}
      onCancel={onCancel}
    >
      <div className="space-y-3">
        <FormField label="How many came back" htmlFor="return-qty" error={valid ? undefined : `At most ${qty(dispatch.sent)}.`}>
          <Input id="return-qty" type="number" min={0} step="any" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} className="h-10 rounded-xl" />
        </FormField>
        {value > 0 ? <Select label="Why" value={reason} options={RETURN_REASONS} onChange={setReason} fullWidth /> : null}
        <FormField label="Note (optional)" htmlFor="return-remark">
          <Input id="return-remark" value={remark} onChange={(e) => setRemark(e.target.value)} className="h-10 rounded-xl" />
        </FormField>
      </div>
    </ConfirmDialog>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { ApiError } from '../api/client'
import {
  fetchTicket,
  fetchTickets,
  replyToTicket,
  updateTicketStatus,
  type Ticket,
} from '../api/tickets'
import { emptyPageMeta, type PageMeta } from '../api/pagination'
import { ConfirmDialog } from '../components/patterns/ConfirmDialog'
import { EmptyState } from '../components/patterns/EmptyState'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { Pagination } from '../components/patterns/Pagination'
import { Badge, Button, Input, Select } from '../components/ui'
import {
  useTicketChannel,
  type TicketMessageCreatedPayload,
} from '../realtime/useTicketChannel'

const PAGE_SIZE = 20

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}

function patchTicketRow(rows: Ticket[], ticket: Ticket): Ticket[] {
  return rows.map((row) =>
    row.id === ticket.id
      ? {
          ...row,
          subject: ticket.subject,
          status: ticket.status,
          status_label: ticket.status_label,
          latest_message: ticket.latest_message ?? row.latest_message,
          updated_at: ticket.updated_at ?? row.updated_at,
        }
      : row,
  )
}

export function TicketsPage() {
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState<Ticket[]>([])
  const [meta, setMeta] = useState<PageMeta>(emptyPageMeta(PAGE_SIZE))
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('open')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<Ticket | null>(null)
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)
  const [closeConfirmOpen, setCloseConfirmOpen] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement | null>(null)
  const messagesCount = detail?.messages?.length ?? 0

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(id)
  }, [query])

  useEffect(() => {
    setPage(1)
  }, [debouncedQuery, status])

  const loadList = useCallback(
    async (opts?: { quiet?: boolean }) => {
      const quiet = Boolean(opts?.quiet)
      if (!quiet) setLoading(true)
      try {
        const result = await fetchTickets({
          status: status === 'all' ? undefined : status,
          search: debouncedQuery || undefined,
          page,
          perPage: PAGE_SIZE,
        })
        setRows(result.items)
        setMeta(result.meta)
      } catch (error) {
        if (!quiet) {
          toast.error('Could not load tickets', {
            description: errorMessage(error, 'Try again.'),
          })
        }
      } finally {
        if (!quiet) setLoading(false)
      }
    },
    [status, debouncedQuery, page],
  )

  useEffect(() => {
    void loadList()
  }, [loadList])

  const loadDetail = useCallback(async (id: string) => {
    const res = await fetchTicket(id)
    setDetail(res.data)
  }, [])

  useEffect(() => {
    setCloseConfirmOpen(false)
    if (!selectedId) {
      setDetail(null)
      return
    }
    let cancelled = false
    loadDetail(selectedId).catch((error) => {
      if (!cancelled) {
        toast.error('Could not open ticket', {
          description: errorMessage(error, 'Try again.'),
        })
      }
    })
    return () => {
      cancelled = true
    }
  }, [selectedId, loadDetail])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [selectedId, messagesCount])

  const onLiveMessage = useCallback(
    (payload: TicketMessageCreatedPayload) => {
      if (!selectedId || payload.ticket_id !== selectedId) return
      setDetail((current) => {
        if (!current || current.id !== payload.ticket_id) return current
        const messages = current.messages ?? []
        if (messages.some((item) => item.id === payload.message.id)) {
          return current
        }
        return {
          ...current,
          status: payload.ticket_status ?? current.status,
          messages: [...messages, payload.message],
          latest_message: payload.message.body,
        }
      })
      setRows((current) =>
        current.map((row) =>
          row.id === payload.ticket_id
            ? {
                ...row,
                latest_message: payload.message.body,
                status: payload.ticket_status ?? row.status,
              }
            : row,
        ),
      )
    },
    [selectedId],
  )

  const { live, fallbackPollMs } = useTicketChannel({
    ticketUuid: selectedId,
    enabled: Boolean(selectedId && detail?.status === 'open'),
    onEvent: onLiveMessage,
  })

  useEffect(() => {
    if (!selectedId || live || detail?.status !== 'open') return
    const timer = window.setInterval(() => {
      void loadDetail(selectedId).catch(() => undefined)
    }, fallbackPollMs)
    return () => window.clearInterval(timer)
  }, [selectedId, live, detail?.status, fallbackPollMs, loadDetail])

  async function onReply() {
    if (!selectedId || !reply.trim()) return
    setBusy(true)
    try {
      const res = await replyToTicket(selectedId, reply.trim())
      setDetail(res.data)
      setReply('')
      setRows((current) => patchTicketRow(current, res.data))
      toast.success('Reply sent')
    } catch (error) {
      toast.error('Could not send reply', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setBusy(false)
    }
  }

  async function onSetStatus(next: 'open' | 'closed') {
    if (!selectedId || !detail) return
    setBusy(true)
    try {
      const res = await updateTicketStatus(selectedId, next)
      setDetail(res.data)
      setRows((current) => patchTicketRow(current, res.data))
      setCloseConfirmOpen(false)
      toast.success(next === 'closed' ? 'Ticket closed' : 'Ticket reopened')
    } catch (error) {
      toast.error('Could not update ticket', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tickets"
        description="Staff support threads for orders, payments, and delivery."
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 sm:max-w-sm">
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search staff, order, subject…"
            aria-label="Search tickets"
          />
        </div>
        <Select
          label="Status"
          value={status}
          options={[
            { value: 'open', label: 'Open' },
            { value: 'closed', label: 'Closed' },
            { value: 'all', label: 'All' },
          ]}
          onChange={setStatus}
        />
      </div>

      {loading && rows.length === 0 ? (
        <PageLoading label="Loading tickets…" />
      ) : !loading && rows.length === 0 ? (
        <EmptyState
          title="No tickets"
          description="Open requests from staff will show up here."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(16rem,20rem)_minmax(0,1fr)] lg:items-stretch">
          <div className="space-y-3">
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
              {rows.map((ticket) => (
                <li key={ticket.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(ticket.id)}
                    className={`flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-canvas ${
                      selectedId === ticket.id ? 'bg-canvas' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">
                        {ticket.subject}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {ticket.user_name ?? 'Staff'}
                        {ticket.order_number ? ` · ${ticket.order_number}` : ''}
                      </p>
                    </div>
                    <Badge tone={ticket.status === 'open' ? 'warn' : 'neutral'}>
                      {ticket.status_label ?? ticket.status}
                    </Badge>
                  </button>
                </li>
              ))}
            </ul>
            <Pagination
              page={meta.currentPage}
              pageSize={meta.perPage}
              total={meta.total}
              onPageChange={setPage}
            />
          </div>

          <section className="rounded-2xl border border-border bg-surface p-4 shadow-sm">
            {!detail ? (
              <p className="text-sm text-ink-muted">Select a ticket to reply.</p>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
                  <div className="min-w-0">
                    <h2 className="font-semibold text-ink">{detail.subject}</h2>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {detail.user_name}
                      {detail.order_number ? ` · ${detail.order_number}` : ''}
                    </p>
                    {detail.order_id ? (
                      <Link
                        to={`/orders?focus=${detail.order_id}`}
                        className="mt-1 inline-flex text-xs font-semibold text-brand hover:underline"
                      >
                        Open order & payment details
                      </Link>
                    ) : null}
                    {detail.status === 'open' ? (
                      <p className="mt-1 text-[11px] font-medium text-ink-faint">
                        {live ? 'Live updates on' : 'Polling for replies'}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    className="h-9 shrink-0 rounded-xl px-3 text-xs"
                    disabled={busy}
                    onClick={() => {
                      if (detail.status === 'open') {
                        setCloseConfirmOpen(true)
                        return
                      }
                      void onSetStatus('open')
                    }}
                  >
                    {detail.status === 'open' ? 'Close' : 'Reopen'}
                  </Button>
                </div>

                <ul className="mt-4 flex h-[min(24rem,55vh)] flex-col gap-3 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden lg:h-[min(32rem,60vh)]">
                  {(detail.messages ?? []).map((message) => {
                    const mine = message.is_staff_reply
                    return (
                      <li
                        key={message.id}
                        className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[min(100%,28rem)] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm ${
                            mine
                              ? 'rounded-br-md bg-brand text-white'
                              : 'rounded-bl-md bg-canvas text-ink'
                          }`}
                        >
                          <p
                            className={`text-[11px] font-semibold uppercase tracking-wide ${
                              mine ? 'text-white/75' : 'text-ink-faint'
                            }`}
                          >
                            {mine ? 'You' : 'Staff'}
                            {message.user_name ? ` · ${message.user_name}` : ''}
                          </p>
                          <p className="mt-1 whitespace-pre-wrap leading-relaxed">
                            {message.body}
                          </p>
                        </div>
                      </li>
                    )
                  })}
                  <div ref={messagesEndRef} aria-hidden />
                </ul>

                {detail.status === 'open' ? (
                  <div className="mt-4 flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-end">
                    <textarea
                      value={reply}
                      onChange={(event) => setReply(event.target.value)}
                      rows={2}
                      className="min-h-[2.75rem] w-full flex-1 rounded-xl border border-border bg-canvas px-3 py-2 text-sm outline-none focus:border-brand"
                      placeholder="Write a reply…"
                    />
                    <Button
                      type="button"
                      className="h-11 shrink-0 rounded-xl px-5"
                      disabled={busy || !reply.trim()}
                      onClick={() => void onReply()}
                    >
                      Send reply
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </section>
        </div>
      )}

      <ConfirmDialog
        open={closeConfirmOpen}
        title="Close this ticket?"
        description={
          detail
            ? `${detail.subject} will be marked closed. Staff can still see it, and you can reopen it later.`
            : null
        }
        confirmLabel="Close ticket"
        cancelLabel="Keep open"
        tone="danger"
        busy={busy}
        onCancel={() => {
          if (!busy) setCloseConfirmOpen(false)
        }}
        onConfirm={() => {
          void onSetStatus('closed')
        }}
      />
    </div>
  )
}

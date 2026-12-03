import { useEffect, useMemo, useState } from 'react'
import { LoaderCircle, Shield } from 'lucide-react'
import { PageHeader } from '../components/patterns/PageHeader'
import { EmptyState } from '../components/patterns/EmptyState'
import { Badge, Input, Skeleton } from '../components/ui'
import {
  accessRoles,
  permissionsByModule,
  type AccessRole,
} from '../data/access'
import { cn } from '../lib/cn'

function RolesSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]" aria-hidden>
      <Skeleton className="h-80 w-full" rounded="xl" />
      <Skeleton className="h-80 w-full" rounded="xl" />
    </div>
  )
}

export function RolesPage() {
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [selectedSlug, setSelectedSlug] = useState(accessRoles[0]?.slug ?? '')

  useEffect(() => {
    const id = window.setTimeout(() => setLoading(false), 650)
    return () => window.clearTimeout(id)
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return accessRoles
    return accessRoles.filter((role) =>
      [role.name, role.slug, role.description, role.portal]
        .join(' ')
        .toLowerCase()
        .includes(q),
    )
  }, [query])

  const selected: AccessRole | undefined =
    filtered.find((role) => role.slug === selectedSlug) ?? filtered[0]

  const groupedPermissions = selected
    ? permissionsByModule(selected.permissionKeys)
    : []

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Roles"
        description="Display name in the UI; slug for APIs and policies. Visitor is a counter customer type, not a login role."
      />

      {loading ? (
        <div className="relative">
          <RolesSkeleton />
          <div className="pointer-events-none absolute inset-x-0 top-28 flex justify-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm text-ink-muted shadow-md">
              <LoaderCircle className="size-4 animate-spin text-brand" aria-hidden />
              Loading roles…
            </div>
          </div>
        </div>
      ) : (
        <>
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search roles by name or slug…"
            className="h-10 max-w-md rounded-full shadow-sm"
            aria-label="Search roles"
          />

          {filtered.length === 0 ? (
            <EmptyState
              title="No roles match"
              description="Try another search. System roles are seeded and cannot be deleted."
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
              <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-md">
                <div className="border-b border-border px-4 py-3">
                  <h2 className="text-sm font-semibold text-ink">Access roles</h2>
                </div>
                <ul className="max-h-[32rem] overflow-y-auto p-2">
                  {filtered.map((role) => {
                    const active = role.slug === selected?.slug
                    return (
                      <li key={role.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedSlug(role.slug)}
                          className={cn(
                            'flex w-full cursor-pointer flex-col gap-1 rounded-xl px-3 py-3 text-left transition',
                            active
                              ? 'bg-brand-muted text-brand'
                              : 'text-ink hover:bg-canvas',
                          )}
                        >
                          <span className="flex items-center gap-2 text-sm font-semibold">
                            <Shield className="size-3.5 shrink-0" aria-hidden />
                            {role.name}
                          </span>
                          <span
                            className={cn(
                              'font-mono text-xs',
                              active ? 'text-brand/80' : 'text-ink-muted',
                            )}
                          >
                            {role.slug}
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>

              {selected ? (
                <section className="rounded-xl border border-border bg-surface p-5 shadow-md">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-semibold text-ink">
                        {selected.name}
                      </h2>
                      <p className="mt-1 text-sm text-ink-muted">
                        {selected.description}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge tone="brand">{selected.portal} portal</Badge>
                      {selected.isSystem ? (
                        <Badge tone="neutral">System</Badge>
                      ) : null}
                    </div>
                  </div>

                  <dl className="mt-5 grid gap-3 rounded-xl border border-border bg-canvas/50 p-4 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-ink-muted">Display name</dt>
                      <dd className="mt-0.5 font-medium text-ink">{selected.name}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Slug (internal)</dt>
                      <dd className="mt-0.5 font-mono text-ink">{selected.slug}</dd>
                    </div>
                  </dl>

                  <div className="mt-6">
                    <h3 className="text-sm font-semibold text-ink">
                      Permissions ({selected.permissionKeys.length})
                    </h3>
                    <div className="mt-3 space-y-4">
                      {groupedPermissions.map(([module, items]) => (
                        <div key={module}>
                          <p className="mb-2 text-xs font-semibold tracking-wide text-ink-faint uppercase">
                            {module}
                          </p>
                          <ul className="space-y-2">
                            {items.map((permission) => (
                              <li
                                key={permission.key}
                                className="rounded-xl border border-border px-3 py-2.5 text-sm shadow-sm"
                              >
                                <p className="font-mono text-xs text-brand">
                                  {permission.key}
                                </p>
                                <p className="mt-0.5 text-ink-muted">
                                  {permission.description}
                                </p>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </>
      )}
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Lock, Plus, Shield } from 'lucide-react'
import { toast } from 'sonner'
import {
  createRole,
  deleteRole,
  fetchPermissions,
  fetchRoles,
  updateRole,
} from '../api/access'
import { emptyPageMeta, type PageMeta } from '../api/pagination'
import { ConfirmDialog } from '../components/patterns/ConfirmDialog'
import { PageHeader } from '../components/patterns/PageHeader'
import { EmptyState } from '../components/patterns/EmptyState'
import { FormField } from '../components/patterns/FormField'
import { PageLoading } from '../components/patterns/PageLoading'
import { Pagination } from '../components/patterns/Pagination'
import { SplitPageSkeleton } from '../components/patterns/pageSkeletons'
import { Badge, Button, Input, Select } from '../components/ui'
import { useMe } from '../context/Me'
import { isProtectedRole, type AccessRole, type Permission, type Portal } from '../data/access'
import { cn } from '../lib/cn'
import { errorMessage } from '../lib/errors'

const PAGE_SIZE = 20

const portalOptions = [
  { value: 'admin', label: 'Admin' },
  { value: 'kitchen', label: 'Kitchen' },
  { value: 'staff', label: 'Staff ordering' },
]

function moduleLabel(module: string) {
  return module.replace(/_/g, ' ')
}

export function RolesPage() {
  const { isSystemAdmin } = useMe()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [page, setPage] = useState(1)
  const [meta, setMeta] = useState<PageMeta>(emptyPageMeta(PAGE_SIZE))
  const [roles, setRoles] = useState<AccessRole[]>([])
  const [catalog, setCatalog] = useState<Permission[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')
  const [draftPortal, setDraftPortal] = useState<Portal>('admin')
  const [draftDescription, setDraftDescription] = useState('')
  const [draftKeys, setDraftKeys] = useState<string[]>([])
  const [deleting, setDeleting] = useState<AccessRole | null>(null)

  async function load() {
    const [roleResult, permissionItems] = await Promise.all([
      fetchRoles({
        search: debouncedQuery || undefined,
        page,
        perPage: PAGE_SIZE,
      }),
      catalog.length === 0 ? fetchPermissions() : Promise.resolve(catalog),
    ])
    setRoles(roleResult.roles)
    setMeta(roleResult.meta)
    if (catalog.length === 0) setCatalog(permissionItems)
    setSelectedId((current) => {
      if (current && roleResult.roles.some((role) => role.id === current)) {
        return current
      }
      return roleResult.roles[0]?.id ?? ''
    })
  }

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(id)
  }, [query])

  useEffect(() => {
    setPage(1)
  }, [debouncedQuery])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    void load()
      .catch((error) => {
        if (cancelled) return
        toast.error('Could not load roles', {
          description: errorMessage(error, 'Kitchen API request failed.'),
        })
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, debouncedQuery])

  const selected: AccessRole | undefined =
    roles.find((role) => role.id === selectedId) ?? roles[0]
  const editingRole = editingId
    ? roles.find((role) => role.id === editingId)
    : undefined
  // Defaults of a built-in role stay ticked unless a System admin edits it.
  const lockedKeys = new Set(
    editingRole && !isSystemAdmin ? editingRole.defaultPermissionKeys : [],
  )
  const canEditSelected = selected
    ? isSystemAdmin || !isProtectedRole(selected.slug)
    : false

  const groupedPermissions = selected
    ? groupFromCatalog(selected.permissionKeys, catalog)
    : []

  const catalogByModule = useMemo(() => {
    const grouped = new Map<string, Permission[]>()
    for (const permission of catalog) {
      const list = grouped.get(permission.module) ?? []
      list.push(permission)
      grouped.set(permission.module, list)
    }
    return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b))
  }, [catalog])

  function toggleKey(key: string) {
    if (lockedKeys.has(key)) return
    setDraftKeys((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    )
  }

  function resetDraft() {
    setCreating(false)
    setEditingId(null)
    setDraftName('')
    setDraftDescription('')
    setDraftKeys([])
    setDraftPortal('admin')
  }

  async function onSaveRole() {
    if (saving) return
    if (!draftName.trim()) {
      toast.error('Enter a role name')
      return
    }
    if (draftKeys.length === 0) {
      toast.error('Choose at least one permission')
      return
    }

    setSaving(true)
    try {
      if (editingId) {
        const role = await updateRole(editingId, {
          name: draftName.trim(),
          description: draftDescription.trim() || undefined,
          permissionKeys: [...new Set([...draftKeys, ...lockedKeys])],
        })
        toast.success('Role updated', { description: role.name })
        resetDraft()
        await load()
        setSelectedId(role.id)
      } else {
        const role = await createRole({
          name: draftName.trim(),
          portal: draftPortal,
          description: draftDescription.trim() || undefined,
          permissionKeys: draftKeys,
        })
        toast.success('Role created', {
          description: `${role.name} is ready to assign.`,
        })
        resetDraft()
        await load()
        setSelectedId(role.id)
      }
    } catch (error) {
      toast.error(
        editingId ? 'Could not update role' : 'Could not create role',
        {
          description: errorMessage(error, 'Try again.'),
        },
      )
    } finally {
      setSaving(false)
    }
  }

  async function onDeleteRole(role: AccessRole) {
    if (role.isSystem || saving) return
    setSaving(true)
    try {
      await deleteRole(role.id)
      setDeleting(null)
      toast.success('Role deleted', { description: role.name })
      resetDraft()
      await load()
    } catch (error) {
      toast.error('Could not delete role', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Roles"
        description="Control what people can do in Kitchen. System roles come with the product; you can add custom roles for your centre."
        actions={
          <Button
            type="button"
            className="h-10 shrink-0 whitespace-nowrap rounded-full px-4"
            onClick={() => {
              if (creating || editingId) {
                resetDraft()
                return
              }
              setCreating(true)
            }}
          >
            <Plus className="size-4 shrink-0" aria-hidden />
            <span className="sm:hidden">
              {creating || editingId ? 'Close' : 'New role'}
            </span>
            <span className="hidden sm:inline">
              {creating || editingId ? 'Close form' : 'New custom role'}
            </span>
          </Button>
        }
      />

      {loading ? (
        <PageLoading label="Loading roles…" chipClassName="top-28">
          <SplitPageSkeleton />
        </PageLoading>
      ) : (
        <>
          {creating || editingId ? (
            <section className="max-w-3xl space-y-4 rounded-xl border border-border bg-surface p-5 shadow-md">
              <h2 className="text-sm font-semibold text-ink">
                {editingRole
                  ? editingRole.isSystem
                    ? `Edit ${editingRole.name}`
                    : 'Edit custom role'
                  : 'New custom role'}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField label="Role name" htmlFor="role-name" required>
                  <Input
                    id="role-name"
                    value={draftName}
                    onChange={(event) => setDraftName(event.target.value)}
                    placeholder="e.g. Branch coordinator"
                    className="h-10 rounded-xl"
                    readOnly={Boolean(editingRole?.isSystem)}
                    title={
                      editingRole?.isSystem
                        ? 'Built-in roles keep their name.'
                        : undefined
                    }
                  />
                </FormField>
                {!editingId ? (
                  <FormField
                    label="Where it applies"
                    htmlFor="role-portal"
                    required
                  >
                    <Select
                      label="Where it applies"
                      value={draftPortal}
                      options={portalOptions}
                      onChange={(value) => setDraftPortal(value as Portal)}
                      fullWidth
                    />
                  </FormField>
                ) : null}
              </div>
              <FormField label="Short description" htmlFor="role-description">
                <Input
                  id="role-description"
                  value={draftDescription}
                  onChange={(event) => setDraftDescription(event.target.value)}
                  placeholder="What this role is for"
                  className="h-10 rounded-xl"
                />
              </FormField>
              <div>
                <p className="text-sm font-medium text-ink">Permissions</p>
                {lockedKeys.size > 0 ? (
                  <p className="mt-0.5 mb-2 flex items-center gap-1.5 text-xs text-ink-muted">
                    <Lock className="size-3" aria-hidden />
                    Locked items are part of this role. Only a System admin can
                    remove them. You can add more.
                  </p>
                ) : (
                  <div className="mb-2" />
                )}
                <div className="max-h-72 space-y-4 overflow-y-auto rounded-xl border border-border bg-canvas/40 p-3">
                  {catalogByModule.map(([module, items]) => (
                    <div key={module}>
                      <p className="mb-1.5 text-xs font-semibold tracking-wide text-ink-faint uppercase">
                        {moduleLabel(module)}
                      </p>
                      <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
                        {items.map((permission) => {
                          const locked = lockedKeys.has(permission.key)
                          const checked =
                            locked || draftKeys.includes(permission.key)
                          return (
                            <li key={permission.key}>
                              <label
                                className={cn(
                                  'flex items-start gap-3 px-3 py-2.5 text-sm',
                                  locked
                                    ? 'cursor-not-allowed bg-canvas/60'
                                    : 'cursor-pointer hover:bg-canvas',
                                )}
                                title={
                                  locked
                                    ? 'Part of this role. Only a System admin can remove it.'
                                    : undefined
                                }
                              >
                                <input
                                  type="checkbox"
                                  className="mt-0.5"
                                  checked={checked}
                                  disabled={locked}
                                  onChange={() => toggleKey(permission.key)}
                                />
                                <span className="min-w-0 flex-1 text-ink">
                                  {permission.description || permission.key}
                                  <PermissionKey value={permission.key} />
                                </span>
                                {locked ? (
                                  <Lock
                                    className="mt-0.5 size-3.5 shrink-0 text-ink-faint"
                                    aria-label="Locked"
                                  />
                                ) : null}
                              </label>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  className="shrink-0 whitespace-nowrap rounded-xl"
                  onClick={resetDraft}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  className="shrink-0 whitespace-nowrap rounded-xl"
                  disabled={saving}
                  onClick={() => void onSaveRole()}
                >
                  {saving
                    ? 'Saving…'
                    : editingId
                      ? 'Save changes'
                      : 'Create role'}
                </Button>
              </div>
            </section>
          ) : null}

          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search roles by name…"
            className="h-10 max-w-md rounded-full shadow-sm"
            aria-label="Search roles"
          />

          {roles.length === 0 ? (
            <EmptyState
              title="No roles match"
              description="Try another search. Built-in roles can’t be deleted."
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
              <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-md">
                <div className="border-b border-border px-4 py-3">
                  <h2 className="text-sm font-semibold text-ink">Roles</h2>
                </div>
                <ul className="max-h-[28rem] overflow-y-auto p-2">
                  {roles.map((role) => {
                    const active = role.id === selected?.id
                    return (
                      <li key={role.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(role.id)}
                          className={cn(
                            'flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-3 text-left text-sm font-semibold transition',
                            active
                              ? 'bg-brand-muted text-brand'
                              : 'text-ink hover:bg-canvas',
                          )}
                        >
                          <Shield className="size-3.5 shrink-0" aria-hidden />
                          <span className="min-w-0 flex-1 truncate">
                            {role.name}
                          </span>
                          {!role.isSystem ? (
                            <Badge tone="info" className="shrink-0">
                              Custom
                            </Badge>
                          ) : null}
                        </button>
                      </li>
                    )
                  })}
                </ul>
                <Pagination
                  page={meta.currentPage}
                  pageSize={meta.perPage}
                  total={meta.total}
                  onPageChange={setPage}
                  className="border-t-0"
                />
              </section>

              {selected ? (
                <section className="max-w-3xl rounded-xl border border-border bg-surface p-5 shadow-md">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-xl font-semibold text-ink">
                        {selected.name}
                      </h2>
                      <p className="mt-1 text-sm text-ink-muted">
                        {selected.description || 'No description yet.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge tone="brand" className="capitalize">
                        {selected.portal}
                      </Badge>
                      {selected.isSystem ? (
                        <Badge tone="neutral">Built-in</Badge>
                      ) : (
                        <Badge tone="info">Custom</Badge>
                      )}
                    </div>
                  </div>

                  {canEditSelected ? (
                    <div className="mt-5 flex flex-wrap gap-2 border-b border-border pb-5">
                      <Button
                        type="button"
                        variant="secondary"
                        className="h-9 rounded-xl px-3"
                        disabled={saving}
                        onClick={() => {
                          setCreating(false)
                          setDraftName(selected.name)
                          setDraftDescription(selected.description)
                          setDraftPortal(selected.portal)
                          setDraftKeys(selected.permissionKeys)
                          setEditingId(selected.id)
                        }}
                      >
                        {selected.isSystem ? 'Add permissions' : 'Edit role'}
                      </Button>
                      {!selected.isSystem ? (
                        <Button
                          type="button"
                          variant="secondary"
                          className="h-9 rounded-xl px-3"
                          disabled={saving}
                          onClick={() => setDeleting(selected)}
                        >
                          Delete role
                        </Button>
                      ) : null}
                    </div>
                  ) : (
                    <p className="mt-5 border-b border-border pb-5 text-sm text-ink-muted">
                      Only a System admin can change this role.
                    </p>
                  )}

                  <div className="mt-6">
                    <h3 className="text-sm font-semibold text-ink">
                      Permissions ({selected.permissionKeys.length})
                    </h3>
                    {groupedPermissions.length === 0 ? (
                      <p className="mt-3 text-sm text-ink-muted">
                        No permissions assigned.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-5">
                        {groupedPermissions.map(([module, items]) => (
                          <div key={module}>
                            <p className="mb-1.5 text-xs font-semibold tracking-wide text-ink-faint uppercase">
                              {moduleLabel(module)}
                            </p>
                            <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                              {items.map((permission) => (
                                <li
                                  key={permission.key}
                                  className="border-b border-border/70 py-2 text-sm text-ink last:border-b-0 sm:border-b"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <span className="min-w-0">
                                      {permission.description || permission.key}
                                      <PermissionKey value={permission.key} />
                                    </span>
                                    {selected.isSystem ? (
                                      selected.defaultPermissionKeys.includes(
                                        permission.key,
                                      ) ? (
                                        <Badge tone="neutral" className="shrink-0">
                                          Default
                                        </Badge>
                                      ) : (
                                        <Badge tone="info" className="shrink-0">
                                          Added
                                        </Badge>
                                      )
                                    ) : null}
                                  </div>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              ) : null}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title={deleting ? `Delete ${deleting.name}?` : 'Delete role?'}
        description="People with this role lose what it lets them do. This can't be undone."
        confirmLabel="Delete role"
        tone="danger"
        busy={saving}
        onConfirm={() => {
          if (deleting) void onDeleteRole(deleting)
        }}
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}

function groupFromCatalog(keys: string[], catalog: Permission[]) {
  const set = new Set(keys)
  const grouped = new Map<string, Permission[]>()
  for (const permission of catalog) {
    if (!set.has(permission.key)) continue
    const list = grouped.get(permission.module) ?? []
    list.push(permission)
    grouped.set(permission.module, list)
  }
  return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b))
}

/** The permission's key, e.g. orders.view, shown small under its label. */
function PermissionKey({ value }: { value: string }) {
  return (
    <span className="mt-0.5 block font-mono text-[11px] text-ink-faint">
      {value}
    </span>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { LoaderCircle, RefreshCw, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import {
  assignUserRole,
  deactivateUser,
  fetchAllRoles,
  fetchUsers,
  restoreUser,
  revokeUserRole,
  suspendUser,
  runStaffSyncAndWait,
  type StaffSyncResult,
} from '../api/access'
import { fetchVisitors } from '../api/customers'
import { fetchAllActiveKitchens, type Kitchen } from '../api/organisation'
import { useMe } from '../context/Me'
import { useNotifications } from '../context/Notifications'
import {
  DataTable,
  type DataTableColumn,
} from '../components/patterns/DataTable'
import { PageHeader } from '../components/patterns/PageHeader'
import { Pagination } from '../components/patterns/Pagination'
import { Drawer } from '../components/patterns/Drawer'
import { EmptyState } from '../components/patterns/EmptyState'
import { ConfirmDialog } from '../components/patterns/ConfirmDialog'
import { PageLoading } from '../components/patterns/PageLoading'
import { ListPageSkeleton } from '../components/patterns/pageSkeletons'
import { Badge, Button, Input, Select } from '../components/ui'
import {
  isProtectedRole,
  isStaffUser,
  isVisitorUser,
  roleBadgeTone,
  type AccessRole,
  type AdminUser,
  type DirectoryUser,
  type UserRoleAssignment,
  type UserType,
  type UserStatus,
  type VisitorRecord,
} from '../data/access'
import { cn } from '../lib/cn'
import { errorMessage } from '../lib/errors'

const PAGE_SIZE = 8

type Segment = UserType

const statusTone: Record<UserStatus, 'success' | 'warn' | 'neutral'> = {
  active: 'success',
  suspended: 'warn',
  deactivated: 'neutral',
}

const statusOptions = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'deactivated', label: 'Deactivated' },
]

function initials(firstName: string, lastName: string) {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase()
}

function UserAvatar({
  firstName,
  lastName,
  userType,
}: {
  firstName: string
  lastName: string
  userType: UserType
}) {
  return (
    <span
      className={cn(
        'flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
        userType === 'staff'
          ? 'bg-brand-muted text-brand'
          : 'bg-info-muted text-info',
      )}
      aria-hidden
    >
      {initials(firstName, lastName)}
    </span>
  )
}

function TypeChip({ type }: { type: UserType }) {
  return (
    <Badge tone={type === 'staff' ? 'brand' : 'info'} className="capitalize">
      {type}
    </Badge>
  )
}

export function UsersPage() {
  const { upsert } = useNotifications()
  const { isSystemAdmin } = useMe()
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [syncBanner, setSyncBanner] = useState<string | null>(null)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [roles, setRoles] = useState<AccessRole[]>([])
  const [total, setTotal] = useState(0)
  const [visitors, setVisitors] = useState<VisitorRecord[]>([])
  const [visitorTotal, setVisitorTotal] = useState(0)
  const [segment, setSegment] = useState<Segment>('staff')
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [roleFilter, setRoleFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draftRoleSlug, setDraftRoleSlug] = useState('staff')
  const [draftScope, setDraftScope] = useState('global')
  const [draftKitchenUuid, setDraftKitchenUuid] = useState('')
  const [kitchens, setKitchens] = useState<Kitchen[]>([])
  const [statusConfirm, setStatusConfirm] = useState<{
    user: AdminUser
    next: UserStatus
  } | null>(null)
  const [revokeConfirm, setRevokeConfirm] = useState<{
    user: AdminUser
    assignment: UserRoleAssignment
  } | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(id)
  }, [query])

  useEffect(() => {
    setPage(1)
  }, [debouncedQuery, status, roleFilter, segment])

  useEffect(() => {
    let cancelled = false
    void Promise.all([fetchAllRoles(), fetchAllActiveKitchens()])
      .then(([roleItems, kitchenItems]) => {
        if (cancelled) return
        setRoles(roleItems)
        setKitchens(kitchenItems)
        setDraftKitchenUuid((current) => current || kitchenItems[0]?.id || '')
      })
      .catch(() => {
        /* role filter still usable with empty list */
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    if (segment === 'staff') {
      setLoading(true)
      void fetchUsers({
        search: debouncedQuery || undefined,
        status,
        role: roleFilter,
        page,
        perPage: PAGE_SIZE,
      })
        .then((result) => {
          if (cancelled) return
          setUsers(result.users)
          setTotal(result.meta.total)
        })
        .catch((error) => {
          if (cancelled) return
          setUsers([])
          setTotal(0)
          toast.error('Could not load staff', {
            description: errorMessage(
              error,
              'Something went wrong. Try again.',
            ),
          })
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    } else {
      setLoading(true)
      void fetchVisitors({
        search: debouncedQuery || undefined,
        page,
        perPage: PAGE_SIZE,
      })
        .then((result) => {
          if (cancelled) return
          setVisitors(result.items)
          setVisitorTotal(result.meta.total)
        })
        .catch((error) => {
          if (cancelled) return
          setVisitors([])
          setVisitorTotal(0)
          toast.error('Could not load visitors', {
            description: errorMessage(
              error,
              'Something went wrong. Try again.',
            ),
          })
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    }

    return () => {
      cancelled = true
    }
  }, [debouncedQuery, status, roleFilter, page, segment])

  useEffect(() => {
    let cancelled = false
    void fetchVisitors({ page: 1, perPage: 1 })
      .then((result) => {
        if (!cancelled) setVisitorTotal(result.meta.total)
      })
      .catch(() => {
        /* tab count stays at last known value */
      })
    return () => {
      cancelled = true
    }
  }, [])

  const roleFilterOptions = useMemo(
    () => [
      { value: 'all', label: 'All roles' },
      ...roles.map((role) => ({ value: role.slug, label: role.name })),
    ],
    [roles],
  )

  const directory = useMemo<DirectoryUser[]>(
    () => [...users, ...visitors],
    [users, visitors],
  )

  const counts = useMemo(
    () => ({
      staff: total,
      visitor: visitorTotal,
    }),
    [total, visitorTotal],
  )

  const selected = directory.find((user) => user.id === selectedId) ?? null
  const selectedStaff = selected && isStaffUser(selected) ? selected : null
  const selectedVisitor = selected && isVisitorUser(selected) ? selected : null

  const columns = useMemo<DataTableColumn<DirectoryUser>[]>(() => {
    const userColumn: DataTableColumn<DirectoryUser> = {
      id: 'user',
      header: 'User',
      cell: (user) => (
        <div className="flex items-center gap-3">
          <UserAvatar
            firstName={user.firstName}
            lastName={user.lastName}
            userType={user.userType}
          />
          <div className="min-w-0">
            <p className="font-medium text-ink">
              {user.firstName} {user.lastName}
            </p>
            <p className="truncate text-xs text-ink-muted">
              {isStaffUser(user)
                ? `${user.employeeNumber} · ${user.email}`
                : `${user.visitorCode}${user.email ? ` · ${user.email}` : user.phone ? ` · ${user.phone}` : ''}`}
            </p>
          </div>
        </div>
      ),
    }

    if (segment === 'staff') {
      return [
        userColumn,
        {
          id: 'department',
          header: 'Department',
          className: 'text-ink-muted',
          cell: (user) => (isStaffUser(user) ? user.department : '—'),
        },
        {
          id: 'access',
          header: 'Access',
          cell: (user) => {
            if (!isStaffUser(user)) return '—'
            if (user.roles.length === 0) {
              return <span className="text-ink-faint">No roles</span>
            }
            return (
              <span className="text-ink">
                {user.roles.map((role) => role.roleName).join(', ')}
              </span>
            )
          },
        },
        {
          id: 'status',
          header: 'Status',
          cell: (user) =>
            isStaffUser(user) ? (
              <Badge tone={statusTone[user.status]} className="capitalize">
                {user.status}
              </Badge>
            ) : null,
        },
        {
          id: 'lastLogin',
          header: 'Last login',
          className: 'whitespace-nowrap text-ink-muted',
          cell: (user) =>
            isStaffUser(user) ? (user.lastLoginAt ?? 'Never signed in') : '—',
        },
      ]
    }

    return [
      userColumn,
      {
        id: 'contact',
        header: 'Contact',
        className: 'text-ink-muted',
        cell: (user) =>
          isVisitorUser(user) ? (
            <div>
              <p>{user.phone ?? 'No phone'}</p>
              {user.kitchenName ? (
                <p className="text-xs text-ink-faint">{user.kitchenName}</p>
              ) : null}
            </div>
          ) : (
            '—'
          ),
      },
      {
        id: 'orders',
        header: 'Orders',
        className: 'tabular-nums text-ink',
        cell: (user) => (isVisitorUser(user) ? user.orderCount : '—'),
      },
      {
        id: 'lastOrder',
        header: 'Last order',
        className: 'whitespace-nowrap text-ink-muted',
        cell: (user) =>
          isVisitorUser(user) ? (user.lastOrderAt ?? 'No orders yet') : '—',
      },
    ]
  }, [segment])

  function openUser(user: DirectoryUser) {
    setSelectedId(user.id)
    if (isStaffUser(user)) {
      const first = user.roles[0]
      setDraftRoleSlug(
        first && (isSystemAdmin || !isProtectedRole(first.roleSlug))
          ? first.roleSlug
          : 'staff',
      )
      setDraftScope(first?.scopeType ?? 'global')
      setDraftKitchenUuid(first?.kitchenId || kitchens[0]?.id || '')
    }
  }

  function replaceUser(next: AdminUser) {
    setUsers((current) =>
      current.map((user) => (user.id === next.id ? next : user)),
    )
  }

  function publishSyncNotification(
    result: Pick<
      StaffSyncResult,
      'id' | 'status' | 'created' | 'updated' | 'deactivated' | 'error_message'
    >,
  ) {
    if (result.status === 'queued' || result.status === 'running') {
      upsert({
        id: `staff-sync-${result.id}`,
        title: 'Updating staff list',
        body: 'Importing the latest people from your HR system. This may take a moment.',
        time: 'Just now',
        read: false,
        href: '/users',
      })
      setSyncBanner('Updating staff list…')
      return
    }

    if (result.status === 'failed') {
      upsert({
        id: `staff-sync-${result.id}`,
        title: 'Staff update failed',
        body:
          result.error_message ||
          'Could not refresh the staff list. Try again.',
        time: 'Just now',
        read: false,
        href: '/users',
      })
      setSyncBanner(null)
      return
    }

    upsert({
      id: `staff-sync-${result.id}`,
      title: 'Staff list updated',
      body: `${result.created} added · ${result.updated} updated · ${result.deactivated} deactivated`,
      time: 'Just now',
      read: false,
      href: '/users',
    })
    setSyncBanner(null)
  }

  async function onSyncStaff() {
    if (syncing) return
    setSyncing(true)
    setSyncBanner('Updating staff list…')
    toast.message('Updating staff list', {
      description: 'Importing the latest people from your HR system…',
    })
    try {
      const result = await runStaffSyncAndWait({
        onUpdate: publishSyncNotification,
      })
      publishSyncNotification(result)

      if (result.status === 'failed') {
        toast.error('Could not update staff', {
          description: result.error_message || 'Try again in a moment.',
        })
        return
      }
      if (result.status !== 'completed') {
        toast.message('Still updating', {
          description: 'We’ll notify you when the staff list is ready.',
        })
        return
      }
      toast.success('Staff list updated', {
        description: `${result.created} added · ${result.updated} updated · ${result.deactivated} deactivated`,
      })
      const refreshed = await fetchUsers({
        search: debouncedQuery || undefined,
        status,
        role: roleFilter,
        page,
        perPage: PAGE_SIZE,
      })
      setUsers(refreshed.users)
      setTotal(refreshed.meta.total)
    } catch (error) {
      setSyncBanner(null)
      toast.error('Could not update staff', {
        description: errorMessage(error, 'Try again in a moment.'),
      })
    } finally {
      setSyncing(false)
    }
  }

  async function assignRole() {
    if (!selectedStaff || saving) return
    const role = roles.find((item) => item.slug === draftRoleSlug)
    if (!role) {
      toast.error('Choose a role first')
      return
    }
    if (draftScope === 'kitchen' && !draftKitchenUuid) {
      toast.error('Choose which kitchen this role applies to')
      return
    }

    setSaving(true)
    try {
      const next = await assignUserRole(selectedStaff.id, {
        roleKey: role.slug,
        scopeType: draftScope as 'global' | 'kitchen',
        kitchenUuid: draftScope === 'kitchen' ? draftKitchenUuid : undefined,
      })
      replaceUser(next)
      toast.success('Role updated', {
        description: `${role.name} assigned to ${selectedStaff.firstName}.`,
      })
    } catch (error) {
      toast.error('Could not assign role', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  async function applyRevokeRole() {
    if (!revokeConfirm || saving) return
    const { user, assignment } = revokeConfirm
    setSaving(true)
    try {
      const next = await revokeUserRole(user.id, assignment.id)
      replaceUser(next)
      setRevokeConfirm(null)
      toast.success('Role revoked', {
        description: `${assignment.roleName} removed from ${user.firstName}.`,
      })
    } catch (error) {
      toast.error('Could not revoke role', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  async function applyStatusChange() {
    if (!statusConfirm || saving) return
    const { user, next } = statusConfirm
    setSaving(true)
    try {
      const updated =
        next === 'suspended'
          ? await suspendUser(user.id)
          : next === 'deactivated'
            ? await deactivateUser(user.id)
            : await restoreUser(user.id)
      replaceUser(updated)
      setStatusConfirm(null)
      toast.success('User status updated', {
        description: `${user.firstName} ${user.lastName} is now ${updated.status}.`,
      })
    } catch (error) {
      toast.error('Could not update status', {
        description: errorMessage(error, 'Try again in a moment.'),
      })
    } finally {
      setSaving(false)
    }
  }

  const segments: { id: Segment; label: string; count: number }[] = [
    { id: 'staff', label: 'Staff', count: counts.staff },
    { id: 'visitor', label: 'Visitors', count: counts.visitor },
  ]

  const tableRows: DirectoryUser[] = segment === 'staff' ? users : visitors
  const tableTotal = segment === 'staff' ? total : visitorTotal

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Users"
        description="Staff who can sign in, and walk-in visitors from the counter. Roles only apply to staff."
        actions={
          segment === 'staff' ? (
            <Button
              type="button"
              className="h-10 rounded-full px-4"
              disabled={syncing}
              onClick={() => void onSyncStaff()}
            >
              {syncing ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
              ) : (
                <RefreshCw className="size-4" aria-hidden />
              )}
              {syncing ? 'Updating…' : 'Update staff list'}
            </Button>
          ) : undefined
        }
      />

      {syncBanner ? (
        <div
          className="flex items-center gap-2 rounded-xl border border-brand/30 bg-brand-muted px-4 py-3 text-sm text-brand"
          role="status"
          aria-live="polite"
        >
          <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden />
          {syncBanner}
        </div>
      ) : null}

      {loading ? (
        <PageLoading label="Loading directory…">
          <ListPageSkeleton showTabs />
        </PageLoading>
      ) : (
        <>
          <div
            className="inline-flex rounded-full border border-border bg-surface p-1 shadow-sm"
            role="tablist"
            aria-label="User type"
          >
            {segments.map((item) => {
              const active = segment === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSegment(item.id)}
                  className={cn(
                    'inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-3.5 text-sm font-medium transition-colors',
                    active
                      ? 'bg-ink text-white shadow-sm'
                      : 'text-ink-muted hover:bg-canvas hover:text-ink',
                  )}
                >
                  {item.label}
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                      active
                        ? 'bg-white/15 text-white'
                        : 'bg-canvas text-ink-faint',
                    )}
                  >
                    {item.count}
                  </span>
                </button>
              )
            })}
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint"
                aria-hidden
              />
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={
                  segment === 'visitor'
                    ? 'Search by name, phone, or visitor code…'
                    : 'Search by name, email, or employee number…'
                }
                className="h-10 rounded-full pl-10 shadow-sm"
                aria-label="Search users"
              />
            </div>
            {segment === 'staff' ? (
              <>
                <Select
                  label="Status"
                  value={status}
                  options={statusOptions}
                  onChange={setStatus}
                />
                <Select
                  label="Role"
                  value={roleFilter}
                  options={roleFilterOptions}
                  onChange={setRoleFilter}
                />
              </>
            ) : null}
          </div>

          {tableRows.length === 0 ? (
            <EmptyState
              title={
                segment === 'visitor' ? 'No visitors found' : 'No staff found'
              }
              description={
                segment === 'visitor'
                  ? 'Visitors appear here after a counter order is logged with their details.'
                  : 'Update the staff list from HR to bring people into Kitchen Admin.'
              }
              action={
                segment === 'staff' ? (
                  <button
                    type="button"
                    className="text-sm font-semibold text-brand hover:text-brand-hover"
                    onClick={() => void onSyncStaff()}
                  >
                    Update staff list
                  </button>
                ) : undefined
              }
            />
          ) : (
            <DataTable
              columns={columns}
              rows={tableRows}
              getRowId={(user) => user.id}
              onRowClick={openUser}
              minWidthClassName="min-w-[52rem]"
              footer={
                <Pagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={tableTotal}
                  onPageChange={setPage}
                />
              }
            />
          )}
        </>
      )}

      <Drawer
        open={Boolean(selected)}
        title={selected ? `${selected.firstName} ${selected.lastName}` : 'User'}
        description={
          selectedStaff
            ? `${selectedStaff.jobTitle} · ${selectedStaff.department}. Access comes from assigned roles.`
            : selectedVisitor
              ? 'Walk-in visitor — no sign-in. Staff log their orders at the counter.'
              : undefined
        }
        onClose={() => setSelectedId(null)}
      >
        {selectedStaff ? (
          <StaffDrawerBody
            user={selectedStaff}
            roles={roles}
            canManageAdmins={isSystemAdmin}
            kitchens={kitchens}
            draftRoleSlug={draftRoleSlug}
            draftScope={draftScope}
            draftKitchenUuid={draftKitchenUuid}
            saving={saving}
            onDraftRoleSlug={setDraftRoleSlug}
            onDraftScope={setDraftScope}
            onDraftKitchenUuid={setDraftKitchenUuid}
            onAssignRole={() => void assignRole()}
            onRevokeRole={(assignment) =>
              setRevokeConfirm({ user: selectedStaff, assignment })
            }
            onStatusChange={(next) =>
              setStatusConfirm({ user: selectedStaff, next })
            }
          />
        ) : null}
        {selectedVisitor ? (
          <VisitorDrawerBody visitor={selectedVisitor} />
        ) : null}
      </Drawer>

      <ConfirmDialog
        open={Boolean(statusConfirm)}
        title={
          statusConfirm
            ? `Mark ${statusConfirm.user.firstName} as ${statusConfirm.next}?`
            : 'Update status'
        }
        description={
          statusConfirm?.next === 'deactivated'
            ? 'They will no longer be able to sign in to Kitchen Admin. Their company account is unchanged.'
            : statusConfirm?.next === 'suspended'
              ? 'They will be blocked from Kitchen Admin until you reactivate them.'
              : 'They will regain Kitchen Admin access based on their assigned roles.'
        }
        confirmLabel={saving ? 'Updating…' : 'Update status'}
        tone={statusConfirm?.next === 'deactivated' ? 'danger' : 'brand'}
        onCancel={() => {
          if (!saving) setStatusConfirm(null)
        }}
        onConfirm={() => void applyStatusChange()}
      />

      <ConfirmDialog
        open={Boolean(revokeConfirm)}
        title="Remove this role?"
        description={
          revokeConfirm
            ? `${revokeConfirm.assignment.roleName} (${revokeConfirm.assignment.scopeLabel}) will be removed from ${revokeConfirm.user.firstName} ${revokeConfirm.user.lastName}.`
            : null
        }
        confirmLabel={saving ? 'Removing…' : 'Remove role'}
        cancelLabel="Keep role"
        tone="danger"
        busy={saving}
        onCancel={() => {
          if (!saving) setRevokeConfirm(null)
        }}
        onConfirm={() => void applyRevokeRole()}
      />
    </div>
  )
}

function StaffDrawerBody({
  user,
  roles,
  kitchens,
  draftRoleSlug,
  draftScope,
  draftKitchenUuid,
  saving,
  onDraftRoleSlug,
  onDraftScope,
  onDraftKitchenUuid,
  onAssignRole,
  onRevokeRole,
  onStatusChange,
  canManageAdmins,
}: {
  user: AdminUser
  roles: AccessRole[]
  /** Only a System admin gives or removes Admin and System admin, or suspends their holders. */
  canManageAdmins: boolean
  kitchens: Kitchen[]
  draftRoleSlug: string
  draftScope: string
  draftKitchenUuid: string
  saving: boolean
  onDraftRoleSlug: (value: string) => void
  onDraftScope: (value: string) => void
  onDraftKitchenUuid: (value: string) => void
  onAssignRole: () => void
  onRevokeRole: (assignment: UserRoleAssignment) => void
  onStatusChange: (next: UserStatus) => void
}) {
  const holdsAdminRole = user.roles.some((role) =>
    isProtectedRole(role.roleSlug),
  )
  const lockedByAdminRole = holdsAdminRole && !canManageAdmins
  const assignable = roles.filter(
    (role) => canManageAdmins || !isProtectedRole(role.slug),
  )

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <UserAvatar
          firstName={user.firstName}
          lastName={user.lastName}
          userType="staff"
        />
        <TypeChip type="staff" />
        <Badge tone={statusTone[user.status]} className="capitalize">
          {user.status}
        </Badge>
      </div>

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-ink-muted">Employee no.</dt>
          <dd className="mt-0.5 font-medium text-ink">{user.employeeNumber}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-ink-muted">Email</dt>
          <dd className="mt-0.5 font-medium text-ink">{user.email}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Job title</dt>
          <dd className="mt-0.5 font-medium text-ink">{user.jobTitle}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Last login</dt>
          <dd className="mt-0.5 font-medium text-ink">
            {user.lastLoginAt ?? 'Never'}
          </dd>
        </div>
      </dl>

      <div>
        <h3 className="text-sm font-semibold text-ink">Roles</h3>
        <ul className="mt-2 space-y-2">
          {user.roles.length === 0 ? (
            <li className="text-sm text-ink-muted">No roles assigned yet.</li>
          ) : (
            user.roles.map((role) => (
              <li
                key={role.id}
                className="rounded-xl border border-border px-3 py-2.5 text-sm shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-ink">{role.roleName}</p>
                      <Badge tone={roleBadgeTone(role.roleSlug)}>
                        {role.roleName}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-ink-muted">
                      {role.scopeLabel}
                    </p>
                  </div>
                  {canManageAdmins || !isProtectedRole(role.roleSlug) ? (
                    <button
                      type="button"
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-ink-muted transition hover:bg-danger-muted hover:text-danger"
                      aria-label={`Remove ${role.roleName}`}
                      disabled={saving}
                      onClick={() => onRevokeRole(role)}
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  ) : null}
                </div>
              </li>
            ))
          )}
        </ul>
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-canvas/50 p-4">
        <h3 className="text-sm font-semibold text-ink">Add a role</h3>
        <Select
          label="Role"
          value={draftRoleSlug}
          options={assignable.map((role) => ({
            value: role.slug,
            label: role.name,
          }))}
          onChange={onDraftRoleSlug}
          fullWidth
        />
        <Select
          label="Applies to"
          value={draftScope}
          options={[
            { value: 'global', label: 'All kitchens' },
            { value: 'kitchen', label: 'One kitchen' },
          ]}
          onChange={onDraftScope}
          fullWidth
        />
        {draftScope === 'kitchen' ? (
          <Select
            label="Kitchen"
            value={draftKitchenUuid}
            options={kitchens.map((kitchen) => ({
              value: kitchen.id,
              label: kitchen.name,
            }))}
            onChange={onDraftKitchenUuid}
            fullWidth
          />
        ) : null}
        <Button
          type="button"
          className="h-10 w-full rounded-xl"
          disabled={saving || (draftScope === 'kitchen' && !draftKitchenUuid)}
          onClick={onAssignRole}
        >
          {saving ? 'Saving…' : 'Add role'}
        </Button>
      </div>

      {lockedByAdminRole ? (
        <p className="border-t border-border pt-4 text-sm text-ink-muted">
          This person is an Admin. Only a System admin can change their roles or
          suspend them.
        </p>
      ) : (
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          {user.status !== 'suspended' ? (
            <Button
              type="button"
              variant="secondary"
              className="rounded-xl"
              disabled={saving}
              onClick={() => onStatusChange('suspended')}
            >
              Suspend
            </Button>
          ) : null}
          {user.status !== 'active' ? (
            <Button
              type="button"
              variant="secondary"
              className="rounded-xl"
              disabled={saving}
              onClick={() => onStatusChange('active')}
            >
              Reactivate
            </Button>
          ) : null}
          {user.status !== 'deactivated' ? (
            <Button
              type="button"
              className="rounded-xl bg-danger hover:bg-[color-mix(in_srgb,var(--danger)_86%,#222)]"
              disabled={saving}
              onClick={() => onStatusChange('deactivated')}
            >
              Deactivate
            </Button>
          ) : null}
        </div>
      )}
    </div>
  )
}

function VisitorDrawerBody({ visitor }: { visitor: VisitorRecord }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <UserAvatar
          firstName={visitor.firstName}
          lastName={visitor.lastName}
          userType="visitor"
        />
        <TypeChip type="visitor" />
        <Badge tone="neutral">Walk-in</Badge>
      </div>

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-ink-muted">Visitor code</dt>
          <dd className="mt-0.5 font-medium text-ink">{visitor.visitorCode}</dd>
        </div>
        <div>
          <dt className="text-ink-muted">Phone</dt>
          <dd className="mt-0.5 font-medium text-ink">
            {visitor.phone ?? '—'}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Kitchen</dt>
          <dd className="mt-0.5 font-medium text-ink">
            {visitor.kitchenName ?? '—'}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Orders</dt>
          <dd className="mt-0.5 font-medium text-ink tabular-nums">
            {visitor.orderCount}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-ink-muted">Last order</dt>
          <dd className="mt-0.5 font-medium text-ink">
            {visitor.lastOrderAt ?? 'No orders yet'}
          </dd>
        </div>
      </dl>

      <div className="rounded-xl border border-border bg-canvas/50 px-4 py-3 text-sm text-ink-muted">
        Visitors cannot sign in. Roles and staff updates do not apply here.
      </div>
    </div>
  )
}

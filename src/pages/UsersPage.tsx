import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { LoaderCircle, Search, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { DataTable, type DataTableColumn } from '../components/patterns/DataTable'
import { PageHeader } from '../components/patterns/PageHeader'
import { Pagination } from '../components/patterns/Pagination'
import { Drawer } from '../components/patterns/Drawer'
import { EmptyState } from '../components/patterns/EmptyState'
import { ConfirmDialog } from '../components/patterns/ConfirmDialog'
import { Badge, Button, Input, Select, Skeleton } from '../components/ui'
import {
  accessRoles,
  isStaffUser,
  isVisitorUser,
  roleBadgeTone,
  sampleUsers,
  sampleVisitors,
  type AdminUser,
  type DirectoryUser,
  type UserType,
  type UserStatus,
  type VisitorRecord,
} from '../data/access'
import { cn } from '../lib/cn'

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

const roleFilterOptions = [
  { value: 'all', label: 'All roles' },
  ...accessRoles.map((role) => ({ value: role.slug, label: role.name })),
]

function initials(firstName: string, lastName: string) {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase()
}

function UsersSkeleton() {
  return (
    <div className="space-y-4" aria-hidden>
      <Skeleton className="h-10 w-72" rounded="xl" />
      <Skeleton className="h-10 w-full" rounded="xl" />
      <Skeleton className="h-72 w-full" rounded="xl" />
    </div>
  )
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
  const [loading, setLoading] = useState(true)
  const [users, setUsers] = useState(sampleUsers)
  const [visitors] = useState(sampleVisitors)
  const [segment, setSegment] = useState<Segment>('staff')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [roleFilter, setRoleFilter] = useState('all')
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draftRoleSlug, setDraftRoleSlug] = useState('staff')
  const [draftScope, setDraftScope] = useState('global')
  const [statusConfirm, setStatusConfirm] = useState<{
    user: AdminUser
    next: UserStatus
  } | null>(null)

  useEffect(() => {
    const id = window.setTimeout(() => setLoading(false), 700)
    return () => window.clearTimeout(id)
  }, [])

  useEffect(() => {
    setPage(1)
  }, [query, status, roleFilter, segment])

  const directory = useMemo<DirectoryUser[]>(
    () => [...users, ...visitors],
    [users, visitors],
  )

  const counts = useMemo(
    () => ({
      staff: users.length,
      visitor: visitors.length,
    }),
    [users.length, visitors.length],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const pool =
      segment === 'staff'
        ? users
        : visitors

    return pool.filter((user) => {
      if (isStaffUser(user)) {
        if (status !== 'all' && user.status !== status) return false
        if (
          roleFilter !== 'all' &&
          !user.roles.some((role) => role.roleSlug === roleFilter)
        ) {
          return false
        }
        if (!q) return true
        const haystack = [
          user.firstName,
          user.lastName,
          user.email,
          user.employeeNumber,
          user.jobTitle,
          user.department,
        ]
          .join(' ')
          .toLowerCase()
        return haystack.includes(q)
      }

      if (!q) return true
      const haystack = [
        user.firstName,
        user.lastName,
        user.email ?? '',
        user.phone ?? '',
        user.visitorCode,
        user.sponsorName ?? '',
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [users, visitors, query, status, roleFilter, segment])

  const pageUsers = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filtered.slice(start, start + PAGE_SIZE)
  }, [filtered, page])

  const selected = directory.find((user) => user.id === selectedId) ?? null
  const selectedStaff = selected && isStaffUser(selected) ? selected : null
  const selectedVisitor =
    selected && isVisitorUser(selected) ? selected : null

  const showImport = segment === 'staff'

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
            isStaffUser(user)
              ? (user.lastLoginAt ?? 'Never signed in')
              : '—',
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
              {user.sponsorName ? (
                <p className="text-xs text-ink-faint">Host: {user.sponsorName}</p>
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
          isVisitorUser(user)
            ? (user.lastOrderAt ?? 'No orders yet')
            : '—',
      },
    ]
  }, [segment])

  function openUser(user: DirectoryUser) {
    setSelectedId(user.id)
    if (isStaffUser(user)) {
      setDraftRoleSlug(user.roles[0]?.roleSlug ?? 'staff')
      setDraftScope(user.roles[0]?.scopeType ?? 'global')
    }
  }

  function assignRole() {
    if (!selectedStaff) return
    const role = accessRoles.find((item) => item.slug === draftRoleSlug)
    if (!role) return

    const scopeLabel =
      draftScope === 'global' ? 'Global' : 'Main Kitchen'

    setUsers((current) =>
      current.map((user) => {
        if (user.id !== selectedStaff.id) return user
        const withoutSame = user.roles.filter((r) => r.roleSlug !== role.slug)
        return {
          ...user,
          roles: [
            ...withoutSame,
            {
              roleSlug: role.slug,
              roleName: role.name,
              scopeType: draftScope as 'global' | 'kitchen',
              scopeLabel,
            },
          ],
        }
      }),
    )
    toast.success('Role updated', {
      description: `${role.name} · ${scopeLabel} assigned to ${selectedStaff.firstName}.`,
    })
  }

  function applyStatusChange() {
    if (!statusConfirm) return
    const { user, next } = statusConfirm
    setUsers((current) =>
      current.map((item) =>
        item.id === user.id ? { ...item, status: next } : item,
      ),
    )
    setStatusConfirm(null)
    toast.success('User status updated', {
      description: `${user.firstName} ${user.lastName} is now ${next}.`,
    })
  }

  const segments: { id: Segment; label: string; count: number }[] = [
    { id: 'staff', label: 'Staff', count: counts.staff },
    { id: 'visitor', label: 'Visitors', count: counts.visitor },
  ]

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Users"
        description="User directory — staff login accounts and counter visitors. Access roles apply to staff only."
        actions={
          showImport ? (
            <Link
              to="/users/import"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-white shadow-md transition hover:bg-brand-hover"
            >
              <Upload className="size-4" aria-hidden />
              Import staffs
            </Link>
          ) : undefined
        }
      />

      {loading ? (
        <div className="relative">
          <UsersSkeleton />
          <div className="pointer-events-none absolute inset-x-0 top-24 flex justify-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-sm text-ink-muted shadow-md">
              <LoaderCircle className="size-4 animate-spin text-brand" aria-hidden />
              Loading directory…
            </div>
          </div>
        </div>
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
                      active ? 'bg-white/15 text-white' : 'bg-canvas text-ink-faint',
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
                    ? 'Search visitors by name, phone, code…'
                    : 'Search staff by name, email, employee no.…'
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

          {filtered.length === 0 ? (
            <EmptyState
              title="No users match these filters"
              description={
                segment === 'visitor'
                  ? 'Visitors appear when kitchen logs counter orders.'
                  : 'Clear search or import staff from the registry file.'
              }
              action={
                segment === 'staff' ? (
                  <Link
                    to="/users/import"
                    className="text-sm font-semibold text-brand hover:text-brand-hover"
                  >
                    Open import
                  </Link>
                ) : undefined
              }
            />
          ) : (
            <DataTable
              columns={columns}
              rows={pageUsers}
              getRowId={(user) => user.id}
              onRowClick={openUser}
              minWidthClassName="min-w-[52rem]"
              footer={
                <Pagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  total={filtered.length}
                  onPageChange={setPage}
                />
              }
            />
          )}
        </>
      )}

      <Drawer
        open={Boolean(selected)}
        title={
          selected
            ? `${selected.firstName} ${selected.lastName}`
            : 'User'
        }
        description={
          selectedStaff
            ? `${selectedStaff.jobTitle} · ${selectedStaff.department} — access is via roles, not job title.`
            : selectedVisitor
              ? 'Counter visitor — no login account. Kitchen staff log their orders.'
              : undefined
        }
        onClose={() => setSelectedId(null)}
      >
        {selectedStaff ? (
          <StaffDrawerBody
            user={selectedStaff}
            draftRoleSlug={draftRoleSlug}
            draftScope={draftScope}
            onDraftRoleSlug={setDraftRoleSlug}
            onDraftScope={setDraftScope}
            onAssignRole={assignRole}
            onStatusChange={(next) =>
              setStatusConfirm({ user: selectedStaff, next })
            }
          />
        ) : null}
        {selectedVisitor ? <VisitorDrawerBody visitor={selectedVisitor} /> : null}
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
            ? 'They will lose sign-in until reactivated. This does not delete the registry record.'
            : 'Access follows their assigned roles when active.'
        }
        confirmLabel="Update status"
        tone={statusConfirm?.next === 'deactivated' ? 'danger' : 'brand'}
        onCancel={() => setStatusConfirm(null)}
        onConfirm={applyStatusChange}
      />
    </div>
  )
}

function StaffDrawerBody({
  user,
  draftRoleSlug,
  draftScope,
  onDraftRoleSlug,
  onDraftScope,
  onAssignRole,
  onStatusChange,
}: {
  user: AdminUser
  draftRoleSlug: string
  draftScope: string
  onDraftRoleSlug: (value: string) => void
  onDraftScope: (value: string) => void
  onAssignRole: () => void
  onStatusChange: (next: UserStatus) => void
}) {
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
        <h3 className="text-sm font-semibold text-ink">Assigned roles</h3>
        <ul className="mt-2 space-y-2">
          {user.roles.length === 0 ? (
            <li className="text-sm text-ink-muted">No access roles yet.</li>
          ) : (
            user.roles.map((role) => (
              <li
                key={`${role.roleSlug}-${role.scopeLabel}`}
                className="rounded-xl border border-border px-3 py-2.5 text-sm shadow-sm"
              >
                <div className="flex items-center gap-2">
                  <p className="font-medium text-ink">{role.roleName}</p>
                  <Badge tone={roleBadgeTone(role.roleSlug)}>
                    {role.roleSlug}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-ink-muted">{role.scopeLabel}</p>
              </li>
            ))
          )}
        </ul>
      </div>

      <div className="space-y-3 rounded-xl border border-border bg-canvas/50 p-4">
        <h3 className="text-sm font-semibold text-ink">Assign role</h3>
        <Select
          label="Role"
          value={draftRoleSlug}
          options={accessRoles.map((role) => ({
            value: role.slug,
            label: role.name,
          }))}
          onChange={onDraftRoleSlug}
          fullWidth
        />
        <Select
          label="Scope"
          value={draftScope}
          options={[
            { value: 'global', label: 'Global' },
            { value: 'kitchen', label: 'Kitchen' },
          ]}
          onChange={onDraftScope}
          fullWidth
        />
        <Button
          type="button"
          className="h-10 w-full rounded-xl"
          onClick={onAssignRole}
        >
          Save assignment
        </Button>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-border pt-4">
        {user.status !== 'suspended' ? (
          <Button
            type="button"
            variant="secondary"
            className="rounded-xl"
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
            onClick={() => onStatusChange('active')}
          >
            Reactivate
          </Button>
        ) : null}
        {user.status !== 'deactivated' ? (
          <Button
            type="button"
            className="rounded-xl bg-danger hover:bg-[color-mix(in_srgb,var(--danger)_86%,#222)]"
            onClick={() => onStatusChange('deactivated')}
          >
            Deactivate
          </Button>
        ) : null}
      </div>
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
        <Badge tone="neutral">No login</Badge>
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
          <dt className="text-ink-muted">Email</dt>
          <dd className="mt-0.5 font-medium text-ink">
            {visitor.email ?? '—'}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Host / sponsor</dt>
          <dd className="mt-0.5 font-medium text-ink">
            {visitor.sponsorName ?? 'None'}
          </dd>
        </div>
        <div>
          <dt className="text-ink-muted">Orders logged</dt>
          <dd className="mt-0.5 font-medium text-ink tabular-nums">
            {visitor.orderCount}
          </dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-ink-muted">Last counter order</dt>
          <dd className="mt-0.5 font-medium text-ink">
            {visitor.lastOrderAt ?? 'No orders yet'}
          </dd>
        </div>
      </dl>

      <div className="rounded-xl border border-border bg-canvas/50 px-4 py-3 text-sm text-ink-muted">
        Visitors are not sign-in users. Role assignment and registry import do
        not apply here.
      </div>
    </div>
  )
}

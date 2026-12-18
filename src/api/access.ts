import { apiDelete, apiGet, apiPatch, apiPost } from './client'
import type {
  AccessRole,
  AdminUser,
  Permission,
  Portal,
  ScopeType,
  UserRoleAssignment,
  UserStatus,
} from '../data/access'
import { fetchAllPages, mapPageMeta, type PageMeta } from './pagination'

type ApiRoleAssignment = {
  id: string
  role_slug: string
  role_name: string
  scope_type: ScopeType
  scope_label: string
  kitchen_id?: string | null
}

type ApiUser = {
  id: string
  user_type?: 'staff'
  employee_number: string
  first_name: string
  last_name: string
  email: string
  phone?: string | null
  job_title: string | null
  department: string | null
  status: UserStatus
  last_login_at: string | null
  roles?: ApiRoleAssignment[]
  permission_keys?: string[]
}

type ApiRole = {
  id: string
  slug: string
  name: string
  portal: Portal
  description: string | null
  is_system: boolean
  permission_keys?: string[]
  default_permission_keys?: string[]
}

type ApiPermission = {
  id: string
  key: string
  module: string
  description: string | null
}

export type StaffSyncStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'

export type StaffSyncResult = {
  id: string
  status: StaffSyncStatus
  created: number
  updated: number
  deactivated: number
  total: number
  error_message?: string | null
}

export type UsersPageResult = {
  users: AdminUser[]
  meta: {
    currentPage: number
    perPage: number
    total: number
    lastPage: number
  }
}

function mapRoleAssignment(row: ApiRoleAssignment): UserRoleAssignment {
  return {
    id: row.id,
    roleSlug: row.role_slug,
    roleName: row.role_name,
    scopeType: row.scope_type,
    scopeLabel: row.scope_label,
    kitchenId: row.kitchen_id ?? null,
  }
}

export function mapUser(row: ApiUser): AdminUser {
  return {
    id: row.id,
    userType: 'staff',
    employeeNumber: row.employee_number,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    jobTitle: row.job_title ?? '',
    department: row.department ?? '',
    status: row.status,
    lastLoginAt: formatDateTime(row.last_login_at),
    roles: (row.roles ?? []).map(mapRoleAssignment),
  }
}

export function mapRole(row: ApiRole): AccessRole {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    portal: row.portal,
    description: row.description ?? '',
    isSystem: row.is_system,
    permissionKeys: row.permission_keys ?? [],
    defaultPermissionKeys: row.default_permission_keys ?? [],
  }
}

export function mapPermission(row: ApiPermission): Permission {
  return {
    key: row.key,
    module: row.module,
    description: row.description ?? '',
  }
}

function formatDateTime(value: string | null): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export async function fetchUsers(params: {
  search?: string
  status?: string
  role?: string
  page?: number
  perPage?: number
}): Promise<UsersPageResult> {
  const { data, meta } = await apiGet<ApiUser[]>('/users', {
    search: params.search,
    status: params.status,
    role: params.role,
    page: params.page,
    per_page: params.perPage ?? 15,
  })

  return {
    users: data.map(mapUser),
    meta: {
      currentPage: Number(meta?.current_page ?? 1),
      perPage: Number(meta?.per_page ?? 15),
      total: Number(meta?.total ?? data.length),
      lastPage: Number(meta?.last_page ?? 1),
    },
  }
}

export async function suspendUser(id: string): Promise<AdminUser> {
  const { data } = await apiPost<ApiUser>(`/users/${id}/suspend`)
  return mapUser(data)
}

export async function restoreUser(id: string): Promise<AdminUser> {
  const { data } = await apiPost<ApiUser>(`/users/${id}/restore`)
  return mapUser(data)
}

export async function deactivateUser(id: string): Promise<AdminUser> {
  const { data } = await apiPost<ApiUser>(`/users/${id}/deactivate`)
  return mapUser(data)
}

export async function assignUserRole(
  id: string,
  payload: {
    roleKey: string
    scopeType: ScopeType
    kitchenUuid?: string
  },
): Promise<AdminUser> {
  const { data } = await apiPost<ApiUser>(`/users/${id}/roles`, {
    role_key: payload.roleKey,
    scope_type: payload.scopeType,
    kitchen_uuid: payload.kitchenUuid,
  })
  return mapUser(data)
}

export async function revokeUserRole(
  userId: string,
  assignmentId: string,
): Promise<AdminUser> {
  const { data } = await apiDelete<ApiUser>(
    `/users/${userId}/roles/${assignmentId}`,
  )
  return mapUser(data)
}

export async function syncStaffFromHris(): Promise<StaffSyncResult> {
  const { data } = await apiPost<StaffSyncResult>('/staff/sync')
  return data
}

export async function fetchStaffSyncStatus(
  id: string,
): Promise<StaffSyncResult> {
  const { data } = await apiGet<StaffSyncResult>(`/staff/sync/${id}`)
  return data
}

/** Queue sync and poll until completed/failed (or timeout). */
export async function runStaffSyncAndWait(
  options: {
    intervalMs?: number
    timeoutMs?: number
    onUpdate?: (result: StaffSyncResult) => void
  } = {},
): Promise<StaffSyncResult> {
  const intervalMs = options.intervalMs ?? 800
  const timeoutMs = options.timeoutMs ?? 60_000
  let result = await syncStaffFromHris()
  options.onUpdate?.(result)

  if (result.status === 'completed' || result.status === 'failed') {
    return result
  }

  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    await new Promise((resolve) => window.setTimeout(resolve, intervalMs))
    result = await fetchStaffSyncStatus(result.id)
    options.onUpdate?.(result)
    if (result.status === 'completed' || result.status === 'failed') {
      return result
    }
  }

  return result
}

export async function fetchRoles(params?: {
  search?: string
  portal?: string
  page?: number
  perPage?: number
}): Promise<{ roles: AccessRole[]; meta: PageMeta }> {
  const perPage = params?.perPage ?? 20
  const { data, meta } = await apiGet<ApiRole[]>('/roles', {
    search: params?.search,
    portal: params?.portal,
    page: params?.page,
    per_page: perPage,
  })
  return {
    roles: data.map(mapRole),
    meta: mapPageMeta(meta, data.length, perPage),
  }
}

/** Role pickers / filters — every page, so no role is left out. */
export async function fetchAllRoles(search?: string): Promise<AccessRole[]> {
  return fetchAllPages(async (page) => {
    const result = await fetchRoles({ search, perPage: 100, page })
    return { items: result.roles, meta: result.meta }
  })
}

export async function fetchPermissions(): Promise<Permission[]> {
  const { data } = await apiGet<ApiPermission[]>('/permissions')
  return data.map(mapPermission)
}

export async function createRole(payload: {
  name: string
  portal: Portal
  description?: string
  permissionKeys: string[]
}): Promise<AccessRole> {
  const { data } = await apiPost<ApiRole>('/roles', {
    name: payload.name,
    portal: payload.portal,
    description: payload.description,
    permission_keys: payload.permissionKeys,
  })
  return mapRole(data)
}

export async function updateRole(
  id: string,
  payload: {
    name?: string
    description?: string
    permissionKeys?: string[]
  },
): Promise<AccessRole> {
  const { data } = await apiPatch<ApiRole>(`/roles/${id}`, {
    name: payload.name,
    description: payload.description,
    permission_keys: payload.permissionKeys,
  })
  return mapRole(data)
}

export async function deleteRole(id: string): Promise<void> {
  await apiDelete(`/roles/${id}`)
}

/** Access types + static fallbacks. Live Users/Roles pages load from Kitchen API. */

export type UserStatus = 'active' | 'suspended' | 'deactivated'
export type Portal = 'staff' | 'kitchen' | 'admin'
export type ScopeType = 'global' | 'kitchen'
/** Directory user kind — visitors are counter customers, not login roles. */
export type UserType = 'staff' | 'visitor'

export type AccessRole = {
  id: string
  slug: string
  name: string
  portal: Portal
  description: string
  isSystem: boolean
  permissionKeys: string[]
  /** Built-in permissions: only a System admin can remove these. */
  defaultPermissionKeys: string[]
}

export type Permission = {
  key: string
  module: string
  description: string
}

export type UserRoleAssignment = {
  id: string
  roleSlug: string
  roleName: string
  scopeType: ScopeType
  scopeLabel: string
  kitchenId?: string | null
}

export type AdminUser = {
  id: string
  userType: 'staff'
  employeeNumber: string
  firstName: string
  lastName: string
  email: string
  jobTitle: string
  department: string
  status: UserStatus
  lastLoginAt: string | null
  roles: UserRoleAssignment[]
}

export type VisitorRecord = {
  id: string
  userType: 'visitor'
  visitorCode: string
  firstName: string
  lastName: string
  email: string | null
  phone: string | null
  orderCount: number
  lastOrderAt: string | null
  sponsorName: string | null
  kitchenName?: string | null
}

export type DirectoryUser = AdminUser | VisitorRecord

export function isStaffUser(user: DirectoryUser): user is AdminUser {
  return user.userType === 'staff'
}

export function isVisitorUser(user: DirectoryUser): user is VisitorRecord {
  return user.userType === 'visitor'
}

/** Roles only a System admin may give or remove (the server enforces this too). */
export const PROTECTED_ROLE_SLUGS = ['system_admin', 'admin']

export function isProtectedRole(slug: string): boolean {
  return PROTECTED_ROLE_SLUGS.includes(slug)
}

/** Role chip tone for directory lists — privilege reads louder than brand spam. */
export function roleBadgeTone(
  slug: string,
): 'brand' | 'info' | 'warn' | 'neutral' {
  if (slug === 'system_admin' || slug === 'admin') return 'brand'
  if (slug === 'finance' || slug === 'head_of_operations') return 'warn'
  if (slug === 'kitchen_staff' || slug === 'counter_staff') return 'info'
  return 'neutral'
}

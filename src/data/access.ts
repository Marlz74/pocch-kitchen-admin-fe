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

/** Role chip tone for directory lists — privilege reads louder than brand spam. */
export function roleBadgeTone(
  slug: string,
): 'brand' | 'info' | 'warn' | 'neutral' {
  if (slug === 'system_admin' || slug === 'admin') return 'brand'
  if (slug === 'finance' || slug === 'head_of_operations') return 'warn'
  if (slug.startsWith('kitchen')) return 'info'
  return 'neutral'
}

export const permissionsCatalog: Permission[] = [
  { key: 'analytics.view', module: 'reports', description: 'View overview and sales analytics' },
  { key: 'orders.view', module: 'orders', description: 'View orders across scope' },
  { key: 'orders.view_own', module: 'orders', description: 'View own orders' },
  { key: 'orders.create', module: 'orders', description: 'Place staff orders' },
  { key: 'orders.update_status', module: 'orders', description: 'Update kitchen fulfilment status' },
  { key: 'orders.pos_checkout', module: 'orders', description: 'Log POS counter orders' },
  { key: 'menu.view', module: 'menu', description: 'View meals and availability' },
  { key: 'menu.manage', module: 'menu', description: 'Manage meals and availability' },
  { key: 'inventory.manage', module: 'inventory', description: 'Manage stock items and movements' },
  { key: 'pricing.manage', module: 'pricing', description: 'Manage staff discount rules' },
  { key: 'packs.manage', module: 'packs', description: 'Manage staff packs and grants' },
  { key: 'packs.buy', module: 'packs', description: 'Buy purchasable staff packs' },
  { key: 'wallet.view', module: 'wallet', description: 'View own wallet balance and history' },
  { key: 'wallet.grant', module: 'wallet', description: 'Issue company wallet grants' },
  { key: 'finance.view', module: 'finance', description: 'View finance reports and ledger' },
  { key: 'payments.verify', module: 'finance', description: 'Verify gateway payments with the provider' },
  { key: 'refunds.approve', module: 'refunds', description: 'Approve customer refunds' },
  { key: 'refunds.request', module: 'refunds', description: 'Request a refund' },
  { key: 'tickets.create', module: 'tickets', description: 'Open support tickets' },
  { key: 'tickets.manage', module: 'tickets', description: 'Manage tickets for scope' },
  { key: 'exports.manage', module: 'exports', description: 'Create and revoke public sales export links' },
  { key: 'users.manage', module: 'users', description: 'Manage users and sync staff from HRIS' },
  { key: 'roles.manage', module: 'users', description: 'Manage roles and permissions' },
  { key: 'organisation.manage', module: 'organisation', description: 'Manage kitchens and delivery locations' },
  { key: 'settings.manage', module: 'settings', description: 'Manage system settings' },
  { key: 'audit.view', module: 'audit', description: 'View audit logs for sensitive actions' },
]

export const accessRoles: AccessRole[] = [
  {
    id: '1',
    slug: 'system_admin',
    name: 'System admin',
    portal: 'admin',
    description: 'Full platform administration including system configuration.',
    isSystem: true,
    permissionKeys: permissionsCatalog.map((p) => p.key),
  },
  {
    id: '2',
    slug: 'admin',
    name: 'Admin',
    portal: 'admin',
    description: 'Users, roles, packs, grants, analytics, and operational configuration.',
    isSystem: true,
    permissionKeys: [
      'analytics.view',
      'orders.view',
      'menu.view',
      'menu.manage',
      'inventory.manage',
      'pricing.manage',
      'packs.manage',
      'wallet.grant',
      'finance.view',
      'payments.verify',
      'tickets.manage',
      'exports.manage',
      'users.manage',
      'audit.view',
      'roles.manage',
      'organisation.manage',
      'settings.manage',
    ],
  },
  {
    id: '3',
    slug: 'finance',
    name: 'Finance',
    portal: 'admin',
    description: 'Ledger, wallet liability, refunds approval, and financial exports.',
    isSystem: true,
    permissionKeys: [
      'analytics.view',
      'finance.view',
      'payments.verify',
      'refunds.approve',
      'orders.view',
      'audit.view',
      'exports.manage',
    ],
  },
  {
    id: '4',
    slug: 'head_of_operations',
    name: 'Head of operations',
    portal: 'admin',
    description: 'Pricing policy, staff discounts, and operational oversight.',
    isSystem: true,
    permissionKeys: [
      'analytics.view',
      'orders.view',
      'menu.view',
      'pricing.manage',
      'packs.manage',
      'audit.view',
    ],
  },
  {
    id: '5',
    slug: 'kitchen_manager',
    name: 'Kitchen manager',
    portal: 'kitchen',
    description: 'Kitchen-scoped menu, queue, and counter operations.',
    isSystem: true,
    permissionKeys: [
      'orders.view',
      'orders.update_status',
      'orders.pos_checkout',
      'menu.view',
      'menu.manage',
      'inventory.manage',
      'tickets.manage',
      'payments.verify',
      'analytics.view',
    ],
  },
  {
    id: '6',
    slug: 'kitchen_staff',
    name: 'Kitchen staff',
    portal: 'kitchen',
    description: 'Fulfil orders and log counter sales for a kitchen.',
    isSystem: true,
    permissionKeys: [
      'orders.view',
      'orders.update_status',
      'orders.pos_checkout',
      'menu.view',
      'menu.manage',
      'inventory.manage',
      'tickets.manage',
      'payments.verify',
    ],
  },
  {
    id: '7',
    slug: 'staff',
    name: 'Staff',
    portal: 'staff',
    description: 'Order meals, use wallet and packs, raise tickets. Default for HRIS-synced staff.',
    isSystem: true,
    permissionKeys: [
      'orders.view_own',
      'orders.create',
      'menu.view',
      'packs.buy',
      'wallet.view',
      'tickets.create',
      'refunds.request',
    ],
  },
]

export const sampleUsers: AdminUser[] = [
  {
    id: 'u1',
    userType: 'staff',
    employeeNumber: 'EMP-1001',
    firstName: 'Utibe',
    lastName: 'Patrick',
    email: 'utibe.patrick@pocch.ng',
    jobTitle: 'Software engineer',
    department: 'IT',
    status: 'active',
    lastLoginAt: '03 Dec 2026 · 09:12 AM',
    roles: [
      { id: 'ra4', roleSlug: 'admin', roleName: 'Admin', scopeType: 'global', scopeLabel: 'Global' },
    ],
  },
  {
    id: 'u2',
    userType: 'staff',
    employeeNumber: 'EMP-2044',
    firstName: 'Amina',
    lastName: 'Bello',
    email: 'amina.bello@pocch.ng',
    jobTitle: 'Nurse',
    department: 'Nursing',
    status: 'active',
    lastLoginAt: '03 Dec 2026 · 08:40 AM',
    roles: [
      { id: 'ra5', roleSlug: 'staff', roleName: 'Staff', scopeType: 'global', scopeLabel: 'Global' },
    ],
  },
  {
    id: 'u3',
    userType: 'staff',
    employeeNumber: 'EMP-1188',
    firstName: 'Chidi',
    lastName: 'Okafor',
    email: 'chidi.okafor@pocch.ng',
    jobTitle: 'Chef',
    department: 'Catering',
    status: 'active',
    lastLoginAt: '02 Dec 2026 · 01:15 PM',
    roles: [
      {
        id: 'ra1',
        roleSlug: 'kitchen_staff',
        roleName: 'Kitchen staff',
        scopeType: 'kitchen',
        scopeLabel: 'Main Kitchen',
      },
    ],
  },
  {
    id: 'u4',
    userType: 'staff',
    employeeNumber: 'EMP-0902',
    firstName: 'Ngozi',
    lastName: 'Eze',
    email: 'ngozi.eze@pocch.ng',
    jobTitle: 'Accountant',
    department: 'Finance',
    status: 'active',
    lastLoginAt: '03 Dec 2026 · 07:55 AM',
    roles: [
      { id: 'ra6', roleSlug: 'finance', roleName: 'Finance', scopeType: 'global', scopeLabel: 'Global' },
    ],
  },
  {
    id: 'u5',
    userType: 'staff',
    employeeNumber: 'EMP-3310',
    firstName: 'Ibrahim',
    lastName: 'Musa',
    email: 'ibrahim.musa@pocch.ng',
    jobTitle: 'Doctor',
    department: 'Cardiology',
    status: 'suspended',
    lastLoginAt: '20 Nov 2026 · 11:02 AM',
    roles: [
      { id: 'ra7', roleSlug: 'staff', roleName: 'Staff', scopeType: 'global', scopeLabel: 'Global' },
    ],
  },
  {
    id: 'u6',
    userType: 'staff',
    employeeNumber: 'EMP-1555',
    firstName: 'Funke',
    lastName: 'Ade',
    email: 'funke.ade@pocch.ng',
    jobTitle: 'Head of operations',
    department: 'Operations',
    status: 'active',
    lastLoginAt: '03 Dec 2026 · 06:30 AM',
    roles: [
      {
        id: 'ra2',
        roleSlug: 'head_of_operations',
        roleName: 'Head of operations',
        scopeType: 'global',
        scopeLabel: 'Global',
      },
    ],
  },
  {
    id: 'u7',
    userType: 'staff',
    employeeNumber: 'EMP-0771',
    firstName: 'Jane',
    lastName: 'Smith',
    email: 'jane.smith@pocch.ng',
    jobTitle: 'Kitchen manager',
    department: 'Catering',
    status: 'active',
    lastLoginAt: '02 Dec 2026 · 05:45 PM',
    roles: [
      {
        id: 'ra3',
        roleSlug: 'kitchen_manager',
        roleName: 'Kitchen manager',
        scopeType: 'kitchen',
        scopeLabel: 'Main Kitchen',
      },
    ],
  },
  {
    id: 'u8',
    userType: 'staff',
    employeeNumber: 'EMP-4402',
    firstName: 'Mark',
    lastName: 'Essien',
    email: 'mark.essien@pocch.ng',
    jobTitle: 'Radiographer',
    department: 'Diagnostics',
    status: 'deactivated',
    lastLoginAt: null,
    roles: [],
  },
]

export const sampleVisitors: VisitorRecord[] = [
  {
    id: 'v1',
    userType: 'visitor',
    visitorCode: 'VIS-204',
    firstName: 'Tunde',
    lastName: 'Bakare',
    email: 'tunde.bakare@gmail.com',
    phone: '+234 803 441 2290',
    orderCount: 6,
    lastOrderAt: '03 Dec 2026 · 12:18 PM',
    sponsorName: 'Amina Bello',
  },
  {
    id: 'v2',
    userType: 'visitor',
    visitorCode: 'VIS-311',
    firstName: 'Sarah',
    lastName: 'Okoro',
    email: null,
    phone: '+234 701 882 1144',
    orderCount: 2,
    lastOrderAt: '02 Dec 2026 · 01:05 PM',
    sponsorName: null,
  },
  {
    id: 'v3',
    userType: 'visitor',
    visitorCode: 'VIS-088',
    firstName: 'Emeka',
    lastName: 'Nwosu',
    email: 'emeka.n@outlook.com',
    phone: '+234 809 220 6671',
    orderCount: 14,
    lastOrderAt: '03 Dec 2026 · 12:42 PM',
    sponsorName: 'Funke Ade',
  },
  {
    id: 'v4',
    userType: 'visitor',
    visitorCode: 'VIS-450',
    firstName: 'Blessing',
    lastName: 'Udo',
    email: 'blessing.udo@yahoo.com',
    phone: null,
    orderCount: 1,
    lastOrderAt: '28 Nov 2026 · 11:30 AM',
    sponsorName: null,
  },
  {
    id: 'v5',
    userType: 'visitor',
    visitorCode: 'VIS-512',
    firstName: 'David',
    lastName: 'Ibrahim',
    email: null,
    phone: '+234 815 330 9012',
    orderCount: 3,
    lastOrderAt: '01 Dec 2026 · 02:10 PM',
    sponsorName: 'Chidi Okafor',
  },
]

export const sampleDirectory: DirectoryUser[] = [
  ...sampleUsers,
  ...sampleVisitors,
]

export function permissionsByModule(keys: string[]) {
  const set = new Set(keys)
  const grouped = new Map<string, Permission[]>()
  for (const permission of permissionsCatalog) {
    if (!set.has(permission.key)) continue
    const list = grouped.get(permission.module) ?? []
    list.push(permission)
    grouped.set(permission.module, list)
  }
  return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b))
}

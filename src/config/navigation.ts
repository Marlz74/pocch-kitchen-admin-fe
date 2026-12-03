import type { ComponentType } from 'react'
import {
  LayoutDashboard,
  ClipboardList,
  UtensilsCrossed,
  Percent,
  Package,
  Wallet,
  Users,
  Shield,
  Building2,
  Settings,
} from 'lucide-react'

export type NavIcon = ComponentType<{
  className?: string
  'aria-hidden'?: boolean
}>

export type NavItem = {
  to: string
  label: string
  icon: NavIcon
  end?: boolean
  /** Permission slug — filter when auth is wired. */
  permission?: string
}

export type NavSection = {
  id: string
  label?: string
  items: NavItem[]
}

/**
 * Product-aligned admin rail.
 * Access roles (slug) drive which items appear later; job titles never do.
 */
export const navSections: NavSection[] = [
  {
    id: 'overview',
    items: [
      {
        to: '/dashboard',
        label: 'Overview',
        icon: LayoutDashboard,
        end: true,
        permission: 'analytics.view',
      },
    ],
  },
  {
    id: 'operations',
    label: 'Operations',
    items: [
      {
        to: '/orders',
        label: 'Orders',
        icon: ClipboardList,
        permission: 'orders.view',
      },
      {
        to: '/menu',
        label: 'Menu',
        icon: UtensilsCrossed,
        permission: 'menu.view',
      },
      {
        to: '/pricing',
        label: 'Pricing',
        icon: Percent,
        permission: 'pricing.manage',
      },
    ],
  },
  {
    id: 'wallets',
    label: 'Wallets & packs',
    items: [
      {
        to: '/packs',
        label: 'Packs',
        icon: Package,
        permission: 'packs.manage',
      },
    ],
  },
  {
    id: 'finance',
    label: 'Finance',
    items: [
      {
        to: '/finance',
        label: 'Finance',
        icon: Wallet,
        permission: 'finance.view',
      },
    ],
  },
  {
    id: 'access',
    label: 'Access',
    items: [
      {
        to: '/users',
        label: 'Users',
        icon: Users,
        permission: 'users.manage',
      },
      {
        to: '/roles',
        label: 'Roles',
        icon: Shield,
        permission: 'roles.manage',
      },
    ],
  },
  {
    id: 'organisation',
    label: 'Organisation',
    items: [
      {
        to: '/organisation',
        label: 'Organisation',
        icon: Building2,
        permission: 'organisation.manage',
      },
      {
        to: '/settings',
        label: 'Settings',
        icon: Settings,
        permission: 'settings.manage',
      },
    ],
  },
]

/** Seeded access roles — slug is internal; name is UI copy. */
export const defaultAccessRoles = [
  { slug: 'system_admin', name: 'System admin' },
  { slug: 'admin', name: 'Admin' },
  { slug: 'finance', name: 'Finance' },
  { slug: 'head_of_operations', name: 'Head of operations' },
  { slug: 'kitchen_manager', name: 'Kitchen manager' },
  { slug: 'kitchen_staff', name: 'Kitchen staff' },
  { slug: 'staff', name: 'Staff' },
] as const

import type { ComponentType } from 'react'
import {
  LayoutDashboard,
  ClipboardList,
  ChefHat,
  History,
  Warehouse,
  UtensilsCrossed,
  Percent,
  Package,
  Boxes,
  Wallet,
  Users,
  Shield,
  Building2,
  ScrollText,
  LifeBuoy,
  Link2,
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
  /** Permission key, or a list where any one is enough. */
  permission?: string | string[]
}

export type NavSection = {
  id: string
  label?: string
  items: NavItem[]
}

/**
 * The sidebar, grouped by area of work. Each person sees only the items
 * their permissions allow, and a group with nothing in it is hidden, so a
 * role that mixes areas just sees a few short groups.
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
    id: 'counter',
    label: 'Counter',
    items: [
      {
        to: '/orders',
        label: 'Orders',
        icon: ClipboardList,
        permission: 'orders.view',
      },
      {
        to: '/tickets',
        label: 'Tickets',
        icon: LifeBuoy,
        permission: 'tickets.manage',
      },
    ],
  },
  {
    id: 'kitchen',
    label: 'Kitchen',
    items: [
      {
        to: '/kitchen',
        label: 'Kitchen screen',
        icon: ChefHat,
        end: true,
        permission: 'orders.kitchen',
      },
      {
        to: '/kitchen/history',
        label: 'Kitchen history',
        icon: History,
        permission: 'kitchen.reports',
      },
      {
        to: '/kitchen/store',
        label: 'Kitchen store',
        icon: Warehouse,
        permission: ['store.view', 'store.production', 'store.manage'],
      },
    ],
  },
  {
    id: 'menu',
    label: 'Menu & stock',
    items: [
      {
        to: '/menu',
        label: 'Menu',
        icon: UtensilsCrossed,
        permission: ['menu.manage', 'menu.availability'],
      },
      {
        to: '/inventory',
        label: 'Coffee shop stock',
        icon: Boxes,
        permission: 'inventory.manage',
      },
    ],
  },
  {
    id: 'benefits',
    label: 'Staff benefits',
    items: [
      {
        to: '/pricing',
        label: 'Pricing',
        icon: Percent,
        permission: 'pricing.manage',
      },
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
    label: 'Finance & reports',
    items: [
      {
        to: '/finance',
        label: 'Finance',
        icon: Wallet,
        permission: 'finance.view',
      },
      {
        to: '/export-links',
        label: 'Sales exports',
        icon: Link2,
        permission: 'exports.manage',
      },
    ],
  },
  {
    id: 'admin',
    label: 'Admin',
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
      {
        to: '/organisation',
        label: 'Organisation',
        icon: Building2,
        permission: 'organisation.manage',
      },
      {
        to: '/audit',
        label: 'Audit logs',
        icon: ScrollText,
        permission: 'audit.view',
      },
    ],
  },
]

/** Seeded access roles — slug is internal; name is UI copy. */

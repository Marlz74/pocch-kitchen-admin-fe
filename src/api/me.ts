import { apiGet } from './client'

export type MeRole = {
  id: string
  role_slug: string
  role_name: string
  scope_type: string
  scope_label: string
  kitchen_id: string | null
}

export type MeUser = {
  id: string
  first_name: string
  last_name: string
  email: string
  permission_keys: string[]
  can_access_admin_portal?: boolean
  is_system_admin?: boolean
  roles?: MeRole[]
}

export async function fetchMe(): Promise<MeUser> {
  const { data } = await apiGet<MeUser>('/me')
  return data
}

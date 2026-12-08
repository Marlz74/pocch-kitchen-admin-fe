import { apiGet } from './client'

export type MeUser = {
  id: string
  first_name: string
  last_name: string
  email: string
  permission_keys: string[]
}

export async function fetchMe(): Promise<MeUser> {
  const { data } = await apiGet<MeUser>('/me')
  return data
}

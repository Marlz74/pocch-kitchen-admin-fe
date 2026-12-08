import { apiGet, apiPatch } from './client'

export type SiteCurrency = {
  code: string
  name: string
  symbol: string
  minor_unit_exponent: number
}

export type SiteSettings = {
  timezone: string
  currency_code: string
  staff_daily_discount_limit: number
  currencies: SiteCurrency[]
  timezones: string[]
}

export async function fetchSiteSettings(): Promise<SiteSettings> {
  const { data } = await apiGet<SiteSettings>('/settings')
  return data
}

export async function updateSiteSettings(payload: {
  timezone?: string
  currency_code?: string
}): Promise<Pick<SiteSettings, 'timezone' | 'currency_code' | 'staff_daily_discount_limit'>> {
  const { data } = await apiPatch<
    Pick<SiteSettings, 'timezone' | 'currency_code' | 'staff_daily_discount_limit'>
  >('/settings', payload)
  return data
}

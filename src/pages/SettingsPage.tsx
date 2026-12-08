import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { ApiError } from '../api/client'
import {
  fetchSiteSettings,
  updateSiteSettings,
  type SiteSettings,
} from '../api/settings'
import { ConfirmDialog } from '../components/patterns/ConfirmDialog'
import { FormField } from '../components/patterns/FormField'
import { PageHeader } from '../components/patterns/PageHeader'
import { PageLoading } from '../components/patterns/PageLoading'
import { ListPageSkeleton } from '../components/patterns/pageSkeletons'
import { Button, Select } from '../components/ui'

function errorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return fallback
}

export function SettingsPage() {
  const [loading, setLoading] = useState(true)
  const [settings, setSettings] = useState<SiteSettings | null>(null)
  const [timezone, setTimezone] = useState('Africa/Lagos')
  const [currencyCode, setCurrencyCode] = useState('NGN')
  const [saving, setSaving] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)

  async function load() {
    setLoading(true)
    try {
      const result = await fetchSiteSettings()
      setSettings(result)
      setTimezone(result.timezone)
      setCurrencyCode(result.currency_code)
    } catch (error) {
      toast.error('Could not load settings', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const dirty =
    settings != null &&
    (timezone !== settings.timezone || currencyCode !== settings.currency_code)

  async function save() {
    setSaving(true)
    try {
      const updated = await updateSiteSettings({
        timezone,
        currency_code: currencyCode,
      })
      setSettings((current) =>
        current
          ? {
              ...current,
              timezone: updated.timezone,
              currency_code: updated.currency_code,
              staff_daily_discount_limit: updated.staff_daily_discount_limit,
            }
          : current,
      )
      setConfirmOpen(false)
      toast.success('Settings saved')
    } catch (error) {
      toast.error('Could not save settings', {
        description: errorMessage(error, 'Try again.'),
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Settings"
        description="Site timezone and currency. Daily discount calendar days use this timezone from server time."
      />

      {loading || !settings ? (
        <PageLoading label="Loading settings…">
          <ListPageSkeleton />
        </PageLoading>
      ) : (
        <section className="max-w-xl space-y-5 rounded-xl border border-border bg-surface p-5 shadow-sm sm:p-6">
          <div>
            <h2 className="text-sm font-semibold text-ink">Site defaults</h2>
            <p className="mt-1 text-sm text-ink-muted">
              Daily discount entitlement and kitchen hours are interpreted in the
              site timezone. Currency applies to packs and grants.
            </p>
          </div>

          <Select
            label="Timezone"
            value={timezone}
            options={settings.timezones.map((tz) => ({
              value: tz,
              label: tz,
            }))}
            onChange={setTimezone}
            fullWidth
          />

          <Select
            label="Currency"
            value={currencyCode}
            options={settings.currencies.map((currency) => ({
              value: currency.code,
              label: `${currency.code} · ${currency.name}`,
            }))}
            onChange={setCurrencyCode}
            fullWidth
          />

          <FormField
            label="Daily discount limit"
            htmlFor="daily-limit-readonly"
            hint="Managed on the Pricing page."
          >
            <p
              id="daily-limit-readonly"
              className="rounded-xl border border-border bg-canvas px-3.5 py-2.5 text-sm font-medium tabular-nums text-ink"
            >
              {settings.staff_daily_discount_limit} order
              {settings.staff_daily_discount_limit === 1 ? '' : 's'} / day
            </p>
          </FormField>

          <Button
            type="button"
            className="h-10 rounded-xl px-5"
            disabled={!dirty || saving}
            onClick={() => setConfirmOpen(true)}
          >
            Save settings
          </Button>
        </section>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Save site settings?"
        description={`${timezone} · ${currencyCode}. Daily discount days follow this timezone from server time.`}
        confirmLabel="Save"
        cancelLabel="Back"
        busy={saving}
        onCancel={() => {
          if (!saving) setConfirmOpen(false)
        }}
        onConfirm={() => void save()}
      />
    </div>
  )
}

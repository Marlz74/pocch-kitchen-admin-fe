import { PageHeader } from '../components/patterns/PageHeader'

export function PlaceholderPage({
  title,
  description,
}: {
  title: string
  description: string
}) {
  return (
    <div className="space-y-6 animate-fade">
      <PageHeader title={title} description={description} />
      <div className="rounded-xl border border-dashed border-border-strong bg-surface px-6 py-16 text-center shadow-sm">
        <p className="text-sm text-ink-muted">
          This module lands in a later week. Navigation is wired for the shell.
        </p>
      </div>
    </div>
  )
}

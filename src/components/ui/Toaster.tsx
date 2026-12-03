import { Toaster as SonnerToaster } from 'sonner'

export function Toaster() {
  return (
    <SonnerToaster
      position="top-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            'border border-border bg-surface text-ink shadow-lg rounded-xl font-sans',
          title: 'text-sm font-semibold text-ink',
          description: 'text-sm text-ink-muted',
          actionButton: 'bg-brand text-white',
          cancelButton: 'bg-canvas text-ink-muted',
          closeButton: 'bg-surface border-border text-ink-muted',
        },
      }}
    />
  )
}

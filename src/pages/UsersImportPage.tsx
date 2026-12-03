import { useState, type DragEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, FileSpreadsheet, LoaderCircle, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { DataTable } from '../components/patterns/DataTable'
import { PageHeader } from '../components/patterns/PageHeader'
import { Button } from '../components/ui'
import { cn } from '../lib/cn'

type PreviewRow = {
  employeeNumber: string
  name: string
  email: string
  department: string
  action: 'create' | 'update' | 'deactivate'
}

const samplePreview: PreviewRow[] = [
  {
    employeeNumber: 'EMP-5001',
    name: 'Grace Okon',
    email: 'grace.okon@pocch.ng',
    department: 'Nursing',
    action: 'create',
  },
  {
    employeeNumber: 'EMP-2044',
    name: 'Amina Bello',
    email: 'amina.bello@pocch.ng',
    department: 'Nursing',
    action: 'update',
  },
  {
    employeeNumber: 'EMP-4402',
    name: 'Mark Essien',
    email: 'mark.essien@pocch.ng',
    department: 'Diagnostics',
    action: 'deactivate',
  },
]

const actionLabel = {
  create: 'Create user + Staff role',
  update: 'Update registry',
  deactivate: 'Deactivate leaver',
} as const

export function UsersImportPage() {
  const [fileName, setFileName] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [preview, setPreview] = useState<PreviewRow[] | null>(null)
  const [importing, setImporting] = useState(false)

  function acceptFile(file: File | undefined) {
    if (!file) return
    const ok =
      file.name.endsWith('.csv') ||
      file.type === 'text/csv' ||
      file.type === 'application/vnd.ms-excel'
    if (!ok) {
      toast.error('Use a CSV export', {
        description: 'Staff registry import expects a .csv file.',
      })
      return
    }
    setFileName(file.name)
    setPreview(samplePreview)
    toast.success('File ready to preview', {
      description: 'Sample mapping shown until the import API is wired.',
    })
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    setDragging(false)
    acceptFile(event.dataTransfer.files?.[0])
  }

  async function runImport() {
    if (!preview || importing) return
    setImporting(true)
    try {
      await new Promise((resolve) => window.setTimeout(resolve, 1200))
      toast.success('Import applied', {
        description:
          'New staff get the Staff access role by default. Job titles stay on the profile.',
      })
      setPreview(null)
      setFileName(null)
    } catch {
      toast.error('Import failed', {
        description: 'Try again with a valid registry export.',
      })
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="space-y-6 animate-fade">
      <PageHeader
        title="Import staff registry"
        description="CSV/HR export creates or updates users. Leavers are deactivated. Default access role is Staff."
        actions={
          <Link
            to="/users"
            className="inline-flex h-10 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-semibold text-ink shadow-sm hover:bg-canvas"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Back to users
          </Link>
        }
      />

      <label
        onDragOver={(event) => {
          event.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-6 py-14 text-center shadow-sm transition',
          dragging
            ? 'border-brand bg-brand-muted'
            : 'border-border-strong bg-surface hover:border-brand/40',
        )}
      >
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-brand-muted text-brand">
          <Upload className="size-5" aria-hidden />
        </span>
        <span>
          <span className="block text-sm font-semibold text-ink">
            Drop CSV here or browse
          </span>
          <span className="mt-1 block text-sm text-ink-muted">
            Expected columns: employee number, name, email, department, status
          </span>
        </span>
        <input
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={(event) => acceptFile(event.target.files?.[0])}
        />
        {fileName ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-canvas px-3 py-1.5 text-xs font-medium text-ink">
            <FileSpreadsheet className="size-3.5 text-brand" aria-hidden />
            {fileName}
          </span>
        ) : null}
      </label>

      {preview ? (
        <DataTable
          header={
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-ink">Import preview</h2>
                <p className="text-xs text-ink-muted">
                  Review actions before applying. Visitor is not created as a login
                  role.
                </p>
              </div>
              <Button
                type="button"
                className="h-10 rounded-full px-4 shadow-md"
                disabled={importing}
                aria-busy={importing}
                onClick={runImport}
              >
                {importing ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden />
                ) : null}
                {importing ? 'Importing…' : 'Apply import'}
              </Button>
            </div>
          }
          columns={[
            {
              id: 'employeeNumber',
              header: 'Employee',
              className: 'font-medium text-ink',
              cell: (row) => row.employeeNumber,
            },
            {
              id: 'name',
              header: 'Name',
              cell: (row) => row.name,
            },
            {
              id: 'email',
              header: 'Email',
              className: 'text-ink-muted',
              cell: (row) => row.email,
            },
            {
              id: 'department',
              header: 'Department',
              className: 'text-ink-muted',
              cell: (row) => row.department,
            },
            {
              id: 'action',
              header: 'Action',
              cell: (row) => actionLabel[row.action],
            },
          ]}
          rows={preview}
          getRowId={(row) => row.employeeNumber}
        />
      ) : null}
    </div>
  )
}

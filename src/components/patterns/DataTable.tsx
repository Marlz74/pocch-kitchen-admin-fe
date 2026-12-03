import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'

export type DataTableColumn<T> = {
  id: string
  header: ReactNode
  cell: (row: T, index: number) => ReactNode
  className?: string
  headerClassName?: string
}

export type DataTableProps<T> = {
  columns: DataTableColumn<T>[]
  rows: T[]
  getRowId: (row: T) => string
  onRowClick?: (row: T) => void
  /** Tailwind min-width utility for horizontal scroll, e.g. min-w-[40rem] */
  minWidthClassName?: string
  /** Optional title bar above the table */
  header?: ReactNode
  /** Optional footer (pagination, etc.) */
  footer?: ReactNode
  striped?: boolean
  className?: string
  tableClassName?: string
}

export function DataTable<T>({
  columns,
  rows,
  getRowId,
  onRowClick,
  minWidthClassName = 'min-w-[40rem]',
  header,
  footer,
  striped = true,
  className,
  tableClassName,
}: DataTableProps<T>) {
  return (
    <section
      className={cn(
        'overflow-hidden rounded-xl border border-border bg-surface shadow-md',
        className,
      )}
    >
      {header ? (
        <div className="border-b border-border px-5 py-4">{header}</div>
      ) : null}
      <div className="overflow-x-auto">
        <table
          className={cn(
            'w-full text-left text-sm',
            minWidthClassName,
            tableClassName,
          )}
        >
          <thead className="bg-table-head text-ink-muted">
            <tr className="border-b border-border">
              {columns.map((column) => (
                <th
                  key={column.id}
                  className={cn(
                    'px-5 py-3 font-semibold',
                    column.headerClassName,
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={getRowId(row)}
                className={cn(
                  'border-t border-border/70 text-ink transition-colors',
                  onRowClick && 'cursor-pointer',
                  onRowClick && 'hover:bg-brand-muted/40',
                  striped
                    ? index % 2 === 1
                      ? 'bg-table-stripe'
                      : 'bg-surface'
                    : 'bg-surface',
                )}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((column) => (
                  <td
                    key={column.id}
                    className={cn('px-5 py-3', column.className)}
                  >
                    {column.cell(row, index)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer}
    </section>
  )
}

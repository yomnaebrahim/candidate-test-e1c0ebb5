import { ReactNode } from 'react'

export interface Column<T> {
  key: string
  header: ReactNode
  cell: (row: T) => ReactNode
  headerClassName?: string
  cellClassName?: string
}

interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string | number
  rowClassName?: (row: T) => string
  footer?: ReactNode
}

export function DataTable<T,>({
  columns,
  rows,
  rowKey,
  rowClassName,
  footer,
}: DataTableProps<T>) {
  return (
    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                className={col.headerClassName ?? 'text-left px-4 py-3 font-medium text-slate-600'}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              className={`hover:bg-slate-50 ${rowClassName?.(row) ?? ''}`}
            >
              {columns.map((col) => (
                <td key={col.key} className={col.cellClassName ?? 'px-4 py-3'}>
                  {col.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer && <tfoot className="bg-slate-50 border-t border-slate-200">{footer}</tfoot>}
      </table>
    </div>
  )
}

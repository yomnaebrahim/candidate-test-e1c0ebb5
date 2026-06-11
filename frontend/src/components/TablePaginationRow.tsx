import { ReactNode } from 'react'

interface TablePaginationRowProps {
  page: number
  totalPages: number
  totalCount: number
  pageSize: number
  isFetching: boolean
  onPrev: () => void
  onNext: () => void
  colSpan: number
  leftContent?: ReactNode
  leftColSpan?: number
}

export function TablePaginationRow({
  page,
  totalPages,
  totalCount,
  pageSize,
  isFetching,
  onPrev,
  onNext,
  colSpan,
  leftContent,
  leftColSpan,
}: TablePaginationRowProps) {
  const pageStart = totalCount === 0 ? 0 : (page - 1) * pageSize + 1
  const pageEnd = Math.min(page * pageSize, totalCount)

  return (
    <tr>
      {leftContent !== undefined && (
        <td colSpan={leftColSpan ?? colSpan} className="px-4 py-2 text-slate-500 text-xs">
          {leftContent}
        </td>
      )}
      <td colSpan={colSpan} className="px-4 py-2">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>{pageStart}–{pageEnd} of {totalCount}</span>
          <div className="flex items-center gap-2">
            <button
              onClick={onPrev}
              disabled={page === 1 || isFetching}
              aria-label="Previous page"
              className="px-2 py-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              ← Prev
            </button>
            <span>Page {page} of {totalPages}</span>
            <button
              onClick={onNext}
              disabled={page >= totalPages || isFetching}
              aria-label="Next page"
              className="px-2 py-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next →
            </button>
          </div>
        </div>
      </td>
    </tr>
  )
}

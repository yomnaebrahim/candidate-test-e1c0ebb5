import { useCallback, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import { runBilling, fetchInvoices } from '../api/billing'
import { TablePaginationRow } from '../components/TablePaginationRow'

const PAGE_SIZE = 25

function currentMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export default function Billing() {
  const [month, setMonth] = useState(currentMonth)
  const [page, setPage] = useState(1)
  const [runResult, setRunResult] = useState<string | null>(null)
  const [runError, setRunError] = useState<string | null>(null)

  const invoicesQuery = useQuery({
    queryKey: ['invoices', month, page],
    queryFn: () => fetchInvoices(month, page),
  })

  const billingMutation = useMutation({
    mutationFn: () => runBilling(month),
    onSuccess: (data) => {
      setRunResult(
        `Billing run complete — ${data.invoices_generated} invoice(s) generated.`
      )
      setRunError(null)
      invoicesQuery.refetch()
    },
    onError: () => {
      setRunError('Billing run failed. Please try again.')
      setRunResult(null)
    },
  })

  const invoices = useMemo(() => invoicesQuery.data?.results ?? [], [invoicesQuery.data])
  const totalCount = invoicesQuery.data?.count ?? 0
  const totalPages = useMemo(() => Math.max(1, Math.ceil(totalCount / PAGE_SIZE)), [totalCount])

  const goToPrevPage = useCallback(() => setPage((p) => p - 1), [])
  const goToNextPage = useCallback(() => setPage((p) => p + 1), [])

  const tableFooter = useMemo(() => {
    if (totalPages <= 1) return null
    return (
      <tfoot className="bg-slate-50 border-t border-slate-200">
        <TablePaginationRow
          page={page}
          totalPages={totalPages}
          totalCount={totalCount}
          pageSize={PAGE_SIZE}
          isFetching={invoicesQuery.isFetching}
          onPrev={goToPrevPage}
          onNext={goToNextPage}
          colSpan={3}
        />
      </tfoot>
    )
  }, [page, totalPages, totalCount, invoicesQuery.isFetching, goToPrevPage, goToNextPage])

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 mb-1">Billing</h1>
        <p className="text-slate-500 text-sm">Generate monthly invoices from approved timesheet hours.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-base font-medium text-slate-800 mb-4">Run billing</h2>
        <div className="flex items-end gap-4">
          <div>
            <label htmlFor="month" className="block text-sm font-medium text-slate-700 mb-1">
              Billing month
            </label>
            <input
              id="month"
              type="month"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value)
                setPage(1)
                setRunResult(null)
                setRunError(null)
              }}
              className="border border-slate-300 rounded px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            onClick={() => billingMutation.mutate()}
            disabled={billingMutation.isPending || !month}
            className="bg-indigo-600 text-white text-sm px-4 py-2 rounded hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {billingMutation.isPending ? 'Running…' : 'Run billing'}
          </button>
        </div>

        {runResult && (
          <div className="mt-4 bg-green-50 border border-green-200 text-green-800 text-sm rounded px-3 py-2">
            {runResult}
          </div>
        )}
        {runError && (
          <div className="mt-4 bg-red-50 border border-red-200 text-red-700 text-sm rounded px-3 py-2">
            {runError}
          </div>
        )}
      </div>

      <div>
        <h2 className="text-base font-medium text-slate-800 mb-3">
          Invoices for {month}
        </h2>

        {invoicesQuery.isLoading ? (
          <p className="text-slate-500 text-sm">Loading invoices…</p>
        ) : invoicesQuery.isError ? (
          <p className="text-red-600 text-sm">Failed to load invoices.</p>
        ) : totalCount === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg px-6 py-10 text-center">
            <p className="text-slate-500 text-sm">No invoices for this month.</p>
            <p className="text-slate-400 text-xs mt-1">
              Run billing to generate invoices from approved timesheet entries.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Invoice</th>
                  <th className="text-left px-4 py-3 font-medium text-slate-600">Total</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-4 py-3 text-slate-700">{inv.freelancer_name} — {inv.month}</td>
                    <td className="px-4 py-3 text-slate-700">£{Number(inv.total_amount).toFixed(2)}</td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/billing/invoices/${inv.id}`}
                        className="text-indigo-600 hover:text-indigo-800 font-medium"
                      >
                        View →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
              {tableFooter}
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

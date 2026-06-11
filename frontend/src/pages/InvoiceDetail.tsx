import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { fetchInvoice, resendInvoiceEmail } from '../api/billing'
import { ApiError } from '../api/client'
import { DataTable, Column } from '../components/DataTable'

type InvoiceLine = {
  id: number
  date: string
  hours: string
  daily_rate: string
  amount: string
}

type InvoiceDetail = {
  id: number
  month: string
  company_name: string
  freelancer_name: string
  total_amount: string
  email_sent_at: string | null
  created_at: string
  lines: InvoiceLine[]
}

function formatMonth(month: string) {
  const [year, m] = month.split('-')
  return new Date(Number(year), Number(m) - 1, 1).toLocaleDateString('en-GB', {
    month: 'long',
    year: 'numeric',
  })
}

function formatGBP(amount: string) {
  return `£${Number(amount).toFixed(2)}`
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

const lineColumns: Column<InvoiceLine>[] = [
  {
    key: 'date',
    header: 'Date',
    cellClassName: 'px-4 py-3 text-slate-700',
    cell: (line) => line.date,
  },
  {
    key: 'hours',
    header: 'Hours',
    cellClassName: 'px-4 py-3 text-slate-700',
    cell: (line) => `${line.hours}h`,
  },
  {
    key: 'daily_rate',
    header: 'Day rate',
    cellClassName: 'px-4 py-3 text-slate-700',
    cell: (line) => `${formatGBP(line.daily_rate)}/day`,
  },
  {
    key: 'amount',
    header: 'Amount',
    headerClassName: 'text-right px-4 py-3 font-medium text-slate-600',
    cellClassName: 'px-4 py-3 text-right font-medium text-slate-900',
    cell: (line) => formatGBP(line.amount),
  },
]

export default function InvoiceDetail() {
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()
  const [resendMessage, setResendMessage] = useState<{ text: string; ok: boolean } | null>(null)

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['invoice', id],
    queryFn: () => fetchInvoice(id!),
    retry: false,
  })

  const resendMutation = useMutation({
    mutationFn: () => resendInvoiceEmail(id!),
    onSuccess: () => {
      setResendMessage({ text: 'Email resent successfully.', ok: true })
      queryClient.invalidateQueries({ queryKey: ['invoice', id] })
    },
    onError: () => {
      setResendMessage({ text: 'Failed to resend email. Please try again.', ok: false })
    },
  })

  const isNotFound = isError && error instanceof ApiError && error.status === 404

  if (isLoading) return <p className="text-slate-500">Loading invoice…</p>

  if (isNotFound) {
    return (
      <div>
        <Link to="/billing" className="text-indigo-600 hover:text-indigo-800 text-sm mb-4 inline-block">
          ← Billing
        </Link>
        <div className="bg-white border border-slate-200 rounded-lg px-6 py-12 text-center max-w-md">
          <p className="text-slate-800 font-medium">Invoice not found</p>
          <p className="text-slate-500 text-sm mt-1">
            This invoice doesn't exist yet — billing may not have run for this period.
          </p>
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 rounded px-4 py-3 text-sm">
        Failed to load invoice.
      </div>
    )
  }

  const invoice = data as unknown as InvoiceDetail

  const tableFooter = (
    <tr>
      <td colSpan={3} className="px-4 py-3 text-slate-500 text-xs">
        {invoice.lines.length} line{invoice.lines.length !== 1 ? 's' : ''}
      </td>
      <td className="px-4 py-3 text-right font-semibold text-slate-900">
        {formatGBP(invoice.total_amount)}
      </td>
    </tr>
  )

  return (
    <div className="space-y-6">
      <div>
        <Link to="/billing" className="text-indigo-600 hover:text-indigo-800 text-sm mb-2 inline-block">
          ← Billing
        </Link>
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">
              Invoice #{invoice.id}
            </h1>
            <p className="text-slate-500 text-sm mt-1">
              {invoice.freelancer_name} · {invoice.company_name} · {formatMonth(invoice.month)}
            </p>
          </div>
          {(
            <button
              onClick={() => { setResendMessage(null); resendMutation.mutate() }}
              disabled={resendMutation.isPending}
              className="bg-amber-500 text-white text-sm px-4 py-2 rounded hover:bg-amber-600 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {resendMutation.isPending ? 'Sending…' : 'Resend email'}
            </button>
          )}
        </div>
      </div>

      {resendMessage && (
        <div className={`text-sm rounded px-3 py-2 border ${resendMessage.ok
          ? 'bg-green-50 border-green-200 text-green-800'
          : 'bg-red-50 border-red-200 text-red-700'
        }`}>
          {resendMessage.text}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <dl className="grid grid-cols-2 gap-x-8 gap-y-4 text-sm sm:grid-cols-4">
          <div>
            <dt className="text-slate-500 font-medium">Company</dt>
            <dd className="mt-1 text-slate-900">{invoice.company_name}</dd>
          </div>
          <div>
            <dt className="text-slate-500 font-medium">Freelancer</dt>
            <dd className="mt-1 text-slate-900">{invoice.freelancer_name}</dd>
          </div>
          <div>
            <dt className="text-slate-500 font-medium">Period</dt>
            <dd className="mt-1 text-slate-900">{formatMonth(invoice.month)}</dd>
          </div>
          <div>
            <dt className="text-slate-500 font-medium">Total</dt>
            <dd className="mt-1 text-slate-900 font-semibold">{formatGBP(invoice.total_amount)}</dd>
          </div>
          <div>
            <dt className="text-slate-500 font-medium">Created</dt>
            <dd className="mt-1 text-slate-900">{formatDateTime(invoice.created_at)}</dd>
          </div>
          <div>
            <dt className="text-slate-500 font-medium">Email</dt>
            <dd className="mt-1">
              {invoice.email_sent_at ? (
                <span className="inline-flex items-center gap-1 text-green-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
                  Sent {formatDateTime(invoice.email_sent_at)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-amber-700">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" />
                  Not sent
                </span>
              )}
            </dd>
          </div>
        </dl>
      </div>

      <div>
        <h2 className="text-base font-medium text-slate-800 mb-3">Line items</h2>
        {invoice.lines.length === 0 ? (
          <p className="text-slate-500 text-sm">No line items.</p>
        ) : (
          <DataTable
            columns={lineColumns}
            rows={invoice.lines}
            rowKey={(line) => line.id}
            footer={tableFooter}
          />
        )}
      </div>
    </div>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { fetchContracts } from '../api/contracts'
import { StatusBadge } from '../components/StatusBadge'
import { DataTable, Column } from '../components/DataTable'
import { useAuth } from '../hooks/useAuth'
import { Contract } from '../api/client'

const columns: Column<Contract>[] = [
  {
    key: 'freelancer',
    header: 'Freelancer',
    cellClassName: 'px-4 py-3 font-medium text-slate-800',
    cell: (c) => c.freelancer.name,
  },
  {
    key: 'company',
    header: 'Company',
    cellClassName: 'px-4 py-3 text-slate-600',
    cell: (c) => c.company.name,
  },
  {
    key: 'daily_rate',
    header: 'Daily rate',
    cellClassName: 'px-4 py-3 text-slate-600',
    cell: (c) => `£${Number(c.daily_rate).toFixed(2)}`,
  },
  {
    key: 'period',
    header: 'Period',
    cellClassName: 'px-4 py-3 text-slate-500',
    cell: (c) => `${c.start_date} – ${c.end_date}`,
  },
  {
    key: 'status',
    header: 'Status',
    cellClassName: 'px-4 py-3',
    cell: (c) => <StatusBadge status={c.status} />,
  },
  {
    key: 'actions',
    header: '',
    headerClassName: 'px-4 py-3',
    cellClassName: 'px-4 py-3 text-right',
    cell: (c) => (
      <Link to={`/contracts/${c.id}`} className="text-indigo-600 hover:text-indigo-800 font-medium">
        View →
      </Link>
    ),
  },
]

function ContractsHeader({ isAdmin }: { isAdmin: boolean }) {
  return (
    <div className="flex items-center justify-between mb-6">
      <h1 className="text-xl font-semibold text-slate-900">Contracts</h1>
      {isAdmin && (
        <Link
          to="/contracts/new"
          className="bg-indigo-600 text-white text-sm px-4 py-2 rounded hover:bg-indigo-700"
        >
          New contract
        </Link>
      )}
    </div>
  )
}

export default function ContractList() {
  const { isAdmin } = useAuth()
  const { data, isLoading, isError } = useQuery({
    queryKey: ['contracts'],
    queryFn: fetchContracts,
  })

  if (isLoading) {
    return <p className="text-slate-500">Loading contracts…</p>
  }

  if (isError) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 rounded px-4 py-3 text-sm">
        Failed to load contracts. Please refresh the page.
      </div>
    )
  }

  if (!data || data.length === 0) {
    return (
      <div>
        <ContractsHeader isAdmin={isAdmin} />
        <p className="text-slate-500 text-sm">No contracts found.</p>
      </div>
    )
  }

  return (
    <div>
      <ContractsHeader isAdmin={isAdmin} />
      <DataTable columns={columns} rows={data} rowKey={(c) => c.id} />
    </div>
  )
}

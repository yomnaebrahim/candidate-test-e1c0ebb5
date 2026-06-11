import { Contract } from '../api/client'
import { MultiSelectDropdown } from './MultiSelectDropdown'

export interface ApprovalFilterState {
  contractIds: string[]
  freelancerIds: string[]
  dateFrom: string
  dateTo: string
}

export const EMPTY_FILTERS: ApprovalFilterState = {
  contractIds: [],
  freelancerIds: [],
  dateFrom: '',
  dateTo: '',
}

interface ApprovalFiltersProps {
  contracts: Contract[]
  freelancers: { id: number; name: string }[]
  filters: ApprovalFilterState
  onChange: (filters: ApprovalFilterState) => void
}

const DATE_CLS =
  'border border-slate-300 rounded px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500'

export function ApprovalFilters({ contracts, freelancers, filters, onChange }: ApprovalFiltersProps) {
  const hasFilters =
    filters.contractIds.length > 0 ||
    filters.freelancerIds.length > 0 ||
    !!filters.dateFrom ||
    !!filters.dateTo

  const contractOptions = contracts.map((c) => ({
    value: String(c.id),
    label: `${c.freelancer.name} @ ${c.company.name}`,
  }))

  const freelancerOptions = freelancers.map((f) => ({
    value: String(f.id),
    label: f.name,
  }))

  return (
    <div className="flex flex-wrap items-end gap-3 bg-white border border-slate-200 rounded-lg p-4">
      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-slate-600">Contract</label>
        <MultiSelectDropdown
          options={contractOptions}
          value={filters.contractIds}
          onChange={(contractIds) => onChange({ ...filters, contractIds })}
          placeholder="All contracts"
          className="min-w-[200px]"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-slate-600">Freelancer</label>
        <MultiSelectDropdown
          options={freelancerOptions}
          value={filters.freelancerIds}
          onChange={(freelancerIds) => onChange({ ...filters, freelancerIds })}
          placeholder="All freelancers"
          className="min-w-[160px]"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-slate-600">From</label>
        <input
          type="date"
          value={filters.dateFrom}
          onChange={(e) => onChange({ ...filters, dateFrom: e.target.value })}
          className={DATE_CLS}
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs font-medium text-slate-600">To</label>
        <input
          type="date"
          value={filters.dateTo}
          onChange={(e) => onChange({ ...filters, dateTo: e.target.value })}
          className={DATE_CLS}
        />
      </div>

      {hasFilters && (
        <button
          onClick={() => onChange(EMPTY_FILTERS)}
          className="text-slate-500 text-sm hover:text-slate-700 underline pb-0.5 self-end"
        >
          Clear filters
        </button>
      )}
    </div>
  )
}

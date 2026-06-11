import { api, PaginatedResponse, TimesheetEntry } from './client'

export function fetchTimesheets(params?: {
  status?: string
  contract?: number
  contracts?: number[]
  freelancer?: number
  freelancers?: number[]
  date_from?: string
  date_to?: string
}): Promise<TimesheetEntry[]> {
  const qs = new URLSearchParams()
  if (params?.status) qs.set('status', params.status)
  if (params?.contract !== undefined) qs.append('contract', String(params.contract))
  params?.contracts?.forEach((id) => qs.append('contract', String(id)))
  if (params?.freelancer !== undefined) qs.append('freelancer', String(params.freelancer))
  params?.freelancers?.forEach((id) => qs.append('freelancer', String(id)))
  if (params?.date_from) qs.set('date_from', params.date_from)
  if (params?.date_to) qs.set('date_to', params.date_to)
  const query = qs.toString() ? `?${qs}` : ''
  return api.get(`/api/timesheets/${query}`)
}

export function fetchPaginatedTimesheets(params: {
  status?: string
  contracts?: number[]
  freelancers?: number[]
  date_from?: string
  date_to?: string
  page: number
  page_size?: number
}): Promise<PaginatedResponse<TimesheetEntry>> {
  const qs = new URLSearchParams()
  if (params.status) qs.set('status', params.status)
  params.contracts?.forEach((id) => qs.append('contract', String(id)))
  params.freelancers?.forEach((id) => qs.append('freelancer', String(id)))
  if (params.date_from) qs.set('date_from', params.date_from)
  if (params.date_to) qs.set('date_to', params.date_to)
  qs.set('page', String(params.page))
  if (params.page_size) qs.set('page_size', String(params.page_size))
  return api.get(`/api/timesheets/?${qs}`)
}

export function createTimesheetEntry(data: {
  contract: number
  date: string
  hours: number | string
}): Promise<TimesheetEntry> {
  return api.post('/api/timesheets/', data)
}

export function patchTimesheetEntry(
  id: number,
  data: { status: string; rejection_reason?: string }
): Promise<TimesheetEntry> {
  return api.patch(`/api/timesheets/${id}/`, data)
}

export function bulkUpdateTimesheetEntries(data: {
  ids: number[]
  status: 'approved' | 'rejected'
  rejection_reason?: string
}): Promise<{ updated: number; total: number }> {
  return api.post('/api/timesheets/bulk-update/', data)
}

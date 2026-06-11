import { api, BillingRunResult, Invoice, InvoiceListItem, PaginatedResponse } from './client'

export function runBilling(month: string): Promise<BillingRunResult> {
  return api.post('/api/billing/runs/', { month })
}

export function fetchInvoices(
  month: string,
  page: number,
): Promise<PaginatedResponse<InvoiceListItem>> {
  const qs = new URLSearchParams({ month, page: String(page) })
  return api.get(`/api/invoices/?${qs}`)
}

export function fetchInvoice(id: string | number): Promise<Invoice> {
  return api.get(`/api/invoices/${id}/`)
}

export function resendInvoiceEmail(id: string | number): Promise<{ email_sent_at: string }> {
  return api.post(`/api/invoices/${id}/resend-email/`, {})
}

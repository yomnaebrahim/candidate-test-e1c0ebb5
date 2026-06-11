import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TablePaginationRow } from '../components/TablePaginationRow'

interface Props {
  page?: number
  totalPages?: number
  totalCount?: number
  pageSize?: number
  isFetching?: boolean
  onPrev?: () => void
  onNext?: () => void
  colSpan?: number
  leftContent?: React.ReactNode
  leftColSpan?: number
}

function renderRow(props: Props = {}) {
  const defaults = {
    page: 1,
    totalPages: 4,
    totalCount: 100,
    pageSize: 25,
    isFetching: false,
    onPrev: vi.fn(),
    onNext: vi.fn(),
    colSpan: 3,
  }
  return render(
    <table>
      <tbody>
        <TablePaginationRow {...defaults} {...props} />
      </tbody>
    </table>
  )
}

describe('TablePaginationRow', () => {
  it('shows the correct item range for the current page', () => {
    renderRow({ page: 2, totalCount: 100, pageSize: 25 })
    expect(screen.getByText('26–50 of 100')).toBeInTheDocument()
  })

  it('shows "0–0 of 0" when there are no results', () => {
    renderRow({ totalCount: 0, pageSize: 25 })
    expect(screen.getByText('0–0 of 0')).toBeInTheDocument()
  })

  it('clamps the end of range to totalCount on the last page', () => {
    renderRow({ page: 4, totalPages: 4, totalCount: 88, pageSize: 25 })
    expect(screen.getByText('76–88 of 88')).toBeInTheDocument()
  })

  it('shows the correct page counter', () => {
    renderRow({ page: 2, totalPages: 4 })
    expect(screen.getByText('Page 2 of 4')).toBeInTheDocument()
  })

  it('disables the Prev button on the first page', () => {
    renderRow({ page: 1 })
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
  })

  it('enables the Prev button when not on the first page', () => {
    renderRow({ page: 2 })
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeEnabled()
  })

  it('disables the Next button on the last page', () => {
    renderRow({ page: 4, totalPages: 4 })
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  })

  it('enables the Next button when not on the last page', () => {
    renderRow({ page: 2, totalPages: 4 })
    expect(screen.getByRole('button', { name: 'Next page' })).toBeEnabled()
  })

  it('disables both buttons while fetching', () => {
    renderRow({ page: 2, isFetching: true })
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  })

  it('calls onPrev when the Prev button is clicked', async () => {
    const onPrev = vi.fn()
    renderRow({ page: 2, onPrev })
    await userEvent.click(screen.getByRole('button', { name: 'Previous page' }))
    expect(onPrev).toHaveBeenCalledOnce()
  })

  it('calls onNext when the Next button is clicked', async () => {
    const onNext = vi.fn()
    renderRow({ page: 1, onNext })
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(onNext).toHaveBeenCalledOnce()
  })

  it('renders leftContent in a separate cell when provided', () => {
    renderRow({ leftContent: <span>8h · £600.00 this page</span>, leftColSpan: 4 })
    expect(screen.getByText('8h · £600.00 this page')).toBeInTheDocument()
  })
})

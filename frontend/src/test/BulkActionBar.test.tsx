import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { BulkActionBar } from '../components/BulkActionBar'

const defaults = {
  selectedCount: 3,
  selectedCost: 225,
  isPending: false,
  onApprove: vi.fn(),
  onReject: vi.fn(),
}

describe('BulkActionBar', () => {
  it('renders nothing when selectedCount is 0', () => {
    const { container } = render(<BulkActionBar {...defaults} selectedCount={0} />)
    expect(container.firstChild).toBeNull()
  })

  it('shows the selected count and cost', () => {
    render(<BulkActionBar {...defaults} selectedCount={3} selectedCost={225} />)
    expect(screen.getByText(/3 entries selected/)).toBeInTheDocument()
    expect(screen.getByText(/£225.00 total/)).toBeInTheDocument()
  })

  it('uses singular "entry" when count is 1', () => {
    render(<BulkActionBar {...defaults} selectedCount={1} selectedCost={75} />)
    expect(screen.getByText(/1 entry selected/)).toBeInTheDocument()
  })

  it('calls onApprove when Approve selected is clicked', async () => {
    const onApprove = vi.fn()
    render(<BulkActionBar {...defaults} onApprove={onApprove} />)
    await userEvent.click(screen.getByRole('button', { name: 'Approve selected' }))
    expect(onApprove).toHaveBeenCalledOnce()
  })

  it('calls onReject when Reject selected is clicked', async () => {
    const onReject = vi.fn()
    render(<BulkActionBar {...defaults} onReject={onReject} />)
    await userEvent.click(screen.getByRole('button', { name: 'Reject selected' }))
    expect(onReject).toHaveBeenCalledOnce()
  })

  it('disables both buttons while isPending', () => {
    render(<BulkActionBar {...defaults} isPending />)
    expect(screen.getByRole('button', { name: 'Approve selected' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Reject selected' })).toBeDisabled()
  })
})

import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EntryActionsCell } from '../components/EntryActionsCell'

const defaults = {
  entryId: 42,
  isPending: false,
  isRowPending: false,
  onApprove: vi.fn(),
  onReject: vi.fn(),
}

describe('EntryActionsCell', () => {
  it('renders Approve and Reject buttons normally', () => {
    render(<EntryActionsCell {...defaults} />)
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument()
  })

  it('shows "Updating…" instead of buttons when isRowPending', () => {
    render(<EntryActionsCell {...defaults} isRowPending />)
    expect(screen.getByText('Updating…')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reject' })).not.toBeInTheDocument()
  })

  it('calls onApprove with the entryId when Approve is clicked', async () => {
    const onApprove = vi.fn()
    render(<EntryActionsCell {...defaults} onApprove={onApprove} />)
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }))
    expect(onApprove).toHaveBeenCalledWith(42)
  })

  it('calls onReject with the entryId when Reject is clicked', async () => {
    const onReject = vi.fn()
    render(<EntryActionsCell {...defaults} onReject={onReject} />)
    await userEvent.click(screen.getByRole('button', { name: 'Reject' }))
    expect(onReject).toHaveBeenCalledWith(42)
  })

  it('disables both buttons when isPending but not isRowPending', () => {
    render(<EntryActionsCell {...defaults} isPending />)
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Reject' })).toBeDisabled()
  })
})

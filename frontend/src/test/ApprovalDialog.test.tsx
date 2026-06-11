import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ApprovalDialog } from '../components/ApprovalDialog'
import type { DialogState } from '../components/ApprovalDialog'

const defaults = {
  isPending: false,
  onConfirm: vi.fn(),
  onCancel: vi.fn(),
  onReasonChange: vi.fn(),
}

const approveDialog: DialogState = { type: 'approve', ids: [1, 2, 3], cost: 675 }
const rejectDialog: DialogState = { type: 'reject', ids: [5], reason: '' }

describe('ApprovalDialog', () => {
  it('renders nothing when dialog is null', () => {
    const { container } = render(<ApprovalDialog {...defaults} dialog={null} />)
    expect(container.firstChild).toBeNull()
  })

  describe('approve variant', () => {
    it('shows the correct title for multiple entries', () => {
      render(<ApprovalDialog {...defaults} dialog={approveDialog} />)
      expect(screen.getByText('Approve 3 entries?')).toBeInTheDocument()
    })

    it('shows singular "entry" in the title for one entry', () => {
      render(<ApprovalDialog {...defaults} dialog={{ type: 'approve', ids: [1], cost: 225 }} />)
      expect(screen.getByText('Approve 1 entry?')).toBeInTheDocument()
    })

    it('shows the total value in the body', () => {
      render(<ApprovalDialog {...defaults} dialog={approveDialog} />)
      expect(screen.getByText(/£675.00/)).toBeInTheDocument()
    })

    it('uses "These entries" for multiple', () => {
      render(<ApprovalDialog {...defaults} dialog={approveDialog} />)
      expect(screen.getByText(/These entries will be marked as approved/)).toBeInTheDocument()
    })

    it('uses "This entry" for a single entry', () => {
      render(<ApprovalDialog {...defaults} dialog={{ type: 'approve', ids: [1], cost: 225 }} />)
      expect(screen.getByText(/This entry will be marked as approved/)).toBeInTheDocument()
    })

    it('calls onConfirm when the Approve button is clicked', async () => {
      const onConfirm = vi.fn()
      render(<ApprovalDialog {...defaults} dialog={approveDialog} onConfirm={onConfirm} />)
      await userEvent.click(screen.getByRole('button', { name: 'Approve' }))
      expect(onConfirm).toHaveBeenCalledOnce()
    })

    it('calls onCancel when the Cancel button is clicked', async () => {
      const onCancel = vi.fn()
      render(<ApprovalDialog {...defaults} dialog={approveDialog} onCancel={onCancel} />)
      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
      expect(onCancel).toHaveBeenCalledOnce()
    })
  })

  describe('reject variant', () => {
    it('shows the correct title', () => {
      render(<ApprovalDialog {...defaults} dialog={rejectDialog} />)
      expect(screen.getByText('Reject 1 entry?')).toBeInTheDocument()
    })

    it('renders a textarea for the rejection reason', () => {
      render(<ApprovalDialog {...defaults} dialog={rejectDialog} />)
      expect(screen.getByRole('textbox')).toBeInTheDocument()
    })

    it('disables the Reject confirm button when reason is empty', () => {
      render(<ApprovalDialog {...defaults} dialog={{ ...rejectDialog, reason: '' }} />)
      expect(screen.getByRole('button', { name: 'Reject' })).toBeDisabled()
    })

    it('enables the Reject confirm button when reason is non-empty', () => {
      render(<ApprovalDialog {...defaults} dialog={{ ...rejectDialog, reason: 'Invalid hours' }} />)
      expect(screen.getByRole('button', { name: 'Reject' })).toBeEnabled()
    })

    it('calls onReasonChange when the textarea is typed in', async () => {
      const onReasonChange = vi.fn()
      render(<ApprovalDialog {...defaults} dialog={rejectDialog} onReasonChange={onReasonChange} />)
      await userEvent.type(screen.getByRole('textbox'), 'Bad')
      expect(onReasonChange).toHaveBeenCalled()
    })
  })
})

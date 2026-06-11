import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmDialog } from '../components/ConfirmDialog'

const defaults = {
  open: true,
  title: 'Are you sure?',
  onConfirm: vi.fn(),
  onCancel: vi.fn(),
}

describe('ConfirmDialog', () => {
  it('renders nothing when open is false', () => {
    render(
      <ConfirmDialog {...defaults} open={false}>
        <p>body</p>
      </ConfirmDialog>
    )
    expect(screen.queryByText('Are you sure?')).not.toBeInTheDocument()
  })

  it('renders title and children when open', () => {
    render(
      <ConfirmDialog {...defaults}>
        <p>Some description</p>
      </ConfirmDialog>
    )
    expect(screen.getByText('Are you sure?')).toBeInTheDocument()
    expect(screen.getByText('Some description')).toBeInTheDocument()
  })

  it('calls onConfirm when confirm button is clicked', async () => {
    const onConfirm = vi.fn()
    render(
      <ConfirmDialog {...defaults} onConfirm={onConfirm}>
        <p>body</p>
      </ConfirmDialog>
    )
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('calls onCancel when cancel button is clicked', async () => {
    const onCancel = vi.fn()
    render(
      <ConfirmDialog {...defaults} onCancel={onCancel}>
        <p>body</p>
      </ConfirmDialog>
    )
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledOnce()
  })

  it('shows custom confirmLabel', () => {
    render(
      <ConfirmDialog {...defaults} confirmLabel="Approve">
        <p>body</p>
      </ConfirmDialog>
    )
    expect(screen.getByRole('button', { name: 'Approve' })).toBeInTheDocument()
  })

  it('shows pendingLabel and disables buttons while isPending', () => {
    render(
      <ConfirmDialog {...defaults} confirmLabel="Approve" pendingLabel="Approving…" isPending>
        <p>body</p>
      </ConfirmDialog>
    )
    expect(screen.getByRole('button', { name: 'Approving…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })

  it('falls back to confirmLabel + "…" when isPending but no pendingLabel given', () => {
    render(
      <ConfirmDialog {...defaults} confirmLabel="Delete" isPending>
        <p>body</p>
      </ConfirmDialog>
    )
    expect(screen.getByRole('button', { name: 'Delete…' })).toBeInTheDocument()
  })

  it('disables confirm button when confirmDisabled is true', () => {
    render(
      <ConfirmDialog {...defaults} confirmDisabled>
        <p>body</p>
      </ConfirmDialog>
    )
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled()
  })

  it('does not call onConfirm when confirmDisabled', async () => {
    const onConfirm = vi.fn()
    render(
      <ConfirmDialog {...defaults} onConfirm={onConfirm} confirmDisabled>
        <p>body</p>
      </ConfirmDialog>
    )
    await userEvent.click(screen.getByRole('button', { name: 'Confirm' }))
    expect(onConfirm).not.toHaveBeenCalled()
  })
})

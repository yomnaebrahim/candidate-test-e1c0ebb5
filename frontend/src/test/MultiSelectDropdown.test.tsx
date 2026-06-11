import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MultiSelectDropdown } from '../components/MultiSelectDropdown'

const OPTIONS = [
  { value: '1', label: 'Alice' },
  { value: '2', label: 'Bob' },
  { value: '3', label: 'Carol' },
]

describe('MultiSelectDropdown', () => {
  it('shows placeholder when nothing is selected', () => {
    render(<MultiSelectDropdown options={OPTIONS} value={[]} onChange={vi.fn()} placeholder="All freelancers" />)
    expect(screen.getByText('All freelancers')).toBeInTheDocument()
  })

  it('shows selected count when items are selected', () => {
    render(<MultiSelectDropdown options={OPTIONS} value={['1', '3']} onChange={vi.fn()} />)
    expect(screen.getByText('2 selected')).toBeInTheDocument()
  })

  it('is closed by default — options not visible', () => {
    render(<MultiSelectDropdown options={OPTIONS} value={[]} onChange={vi.fn()} />)
    expect(screen.queryByText('Alice')).not.toBeInTheDocument()
  })

  it('opens the dropdown when the trigger is clicked', async () => {
    render(<MultiSelectDropdown options={OPTIONS} value={[]} onChange={vi.fn()} />)
    await userEvent.click(screen.getByRole('button'))
    expect(screen.getByText('Alice')).toBeInTheDocument()
    expect(screen.getByText('Bob')).toBeInTheDocument()
  })

  it('closes the dropdown on a second click of the trigger', async () => {
    render(<MultiSelectDropdown options={OPTIONS} value={[]} onChange={vi.fn()} />)
    await userEvent.click(screen.getByRole('button'))
    await userEvent.click(screen.getByRole('button'))
    expect(screen.queryByText('Alice')).not.toBeInTheDocument()
  })

  it('calls onChange with the added value when an unchecked option is clicked', async () => {
    const onChange = vi.fn()
    render(<MultiSelectDropdown options={OPTIONS} value={['1']} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button'))
    await userEvent.click(screen.getByLabelText('Bob'))
    expect(onChange).toHaveBeenCalledWith(['1', '2'])
  })

  it('calls onChange with the removed value when a checked option is clicked', async () => {
    const onChange = vi.fn()
    render(<MultiSelectDropdown options={OPTIONS} value={['1', '2']} onChange={onChange} />)
    await userEvent.click(screen.getByRole('button'))
    await userEvent.click(screen.getByLabelText('Alice'))
    expect(onChange).toHaveBeenCalledWith(['2'])
  })

  it('renders checkboxes as checked for selected values', async () => {
    render(<MultiSelectDropdown options={OPTIONS} value={['2']} onChange={vi.fn()} />)
    await userEvent.click(screen.getByRole('button'))
    expect(screen.getByLabelText('Bob')).toBeChecked()
    expect(screen.getByLabelText('Alice')).not.toBeChecked()
  })

  it('shows empty state message when options list is empty', async () => {
    render(<MultiSelectDropdown options={[]} value={[]} onChange={vi.fn()} />)
    await userEvent.click(screen.getByRole('button'))
    expect(screen.getByText('No options available')).toBeInTheDocument()
  })

  it('closes when clicking outside the dropdown', async () => {
    render(
      <div>
        <MultiSelectDropdown options={OPTIONS} value={[]} onChange={vi.fn()} />
        <p data-testid="outside">outside</p>
      </div>
    )
    await userEvent.click(screen.getByRole('button'))
    expect(screen.getByText('Alice')).toBeInTheDocument()
    await userEvent.click(screen.getByTestId('outside'))
    expect(screen.queryByText('Alice')).not.toBeInTheDocument()
  })
})

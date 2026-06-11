import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DataTable, Column } from '../components/DataTable'

type Row = { id: number; name: string; score: number }

const COLUMNS: Column<Row>[] = [
  { key: 'name', header: 'Name', cell: (r) => r.name },
  { key: 'score', header: 'Score', cell: (r) => String(r.score) },
]

const ROWS: Row[] = [
  { id: 1, name: 'Alice', score: 90 },
  { id: 2, name: 'Bob', score: 75 },
]

describe('DataTable', () => {
  it('renders column headers', () => {
    render(<DataTable columns={COLUMNS} rows={ROWS} rowKey={(r) => r.id} />)
    expect(screen.getByText('Name')).toBeInTheDocument()
    expect(screen.getByText('Score')).toBeInTheDocument()
  })

  it('renders a row for each item', () => {
    render(<DataTable columns={COLUMNS} rows={ROWS} rowKey={(r) => r.id} />)
    expect(screen.getByText('Alice')).toBeInTheDocument()
    expect(screen.getByText('Bob')).toBeInTheDocument()
    expect(screen.getByText('90')).toBeInTheDocument()
    expect(screen.getByText('75')).toBeInTheDocument()
  })

  it('renders no data rows when rows is empty', () => {
    render(<DataTable columns={COLUMNS} rows={[]} rowKey={(r) => r.id} />)
    expect(screen.getByText('Name')).toBeInTheDocument()
    expect(screen.queryByText('Alice')).not.toBeInTheDocument()
  })

  it('renders the footer when provided', () => {
    const footer = <tr><td>Total: 2</td></tr>
    render(<DataTable columns={COLUMNS} rows={ROWS} rowKey={(r) => r.id} footer={footer} />)
    expect(screen.getByText('Total: 2')).toBeInTheDocument()
  })

  it('does not render a tfoot when no footer is provided', () => {
    const { container } = render(<DataTable columns={COLUMNS} rows={ROWS} rowKey={(r) => r.id} />)
    expect(container.querySelector('tfoot')).not.toBeInTheDocument()
  })

  it('applies rowClassName to each row', () => {
    const rowClassName = (r: Row) => r.id === 1 ? 'highlight' : ''
    const { container } = render(
      <DataTable columns={COLUMNS} rows={ROWS} rowKey={(r) => r.id} rowClassName={rowClassName} />
    )
    const rows = container.querySelectorAll('tbody tr')
    expect(rows[0].className).toContain('highlight')
    expect(rows[1].className).not.toContain('highlight')
  })

  it('applies custom cellClassName over the default', () => {
    const columns: Column<Row>[] = [
      { key: 'name', header: 'Name', cell: (r) => r.name, cellClassName: 'custom-cell' },
    ]
    const { container } = render(<DataTable columns={columns} rows={ROWS} rowKey={(r) => r.id} />)
    const cells = container.querySelectorAll('td.custom-cell')
    expect(cells).toHaveLength(2)
  })

  it('renders ReactNode headers (e.g. a checkbox)', () => {
    const columns: Column<Row>[] = [
      {
        key: 'select',
        header: <input type="checkbox" aria-label="select all" onChange={vi.fn()} />,
        cell: () => null,
      },
    ]
    render(<DataTable columns={columns} rows={ROWS} rowKey={(r) => r.id} />)
    expect(screen.getByLabelText('select all')).toBeInTheDocument()
  })
})

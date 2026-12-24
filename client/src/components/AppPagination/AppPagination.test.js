import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import AppPagination from './AppPagination'

describe('AppPagination', () => {
  test('does not render for one or fewer pages', () => {
    const { container, rerender } = render(
      <AppPagination count={1} page={1} onChange={jest.fn()} />
    )
    expect(container.firstChild).toBeNull()

    rerender(<AppPagination count={0} page={1} onChange={jest.fn()} />)
    expect(container.firstChild).toBeNull()
  })

  test('renders pagination and reports the selected page', () => {
    const onChange = jest.fn()
    render(<AppPagination count={4} page={1} onChange={onChange} className="pagination" />)

    expect(screen.getByRole('navigation')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'page 1' }).getAttribute('aria-current')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }))
    expect(onChange).toHaveBeenCalledWith(2)
  })
})

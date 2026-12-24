import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import ConfirmationDialog from './ConfirmationDialog'

describe('ConfirmationDialog', () => {
  test('renders the supplied content and invokes confirmation', () => {
    const onConfirm = jest.fn()
    const onClose = jest.fn()

    render(
      <ConfirmationDialog
        open
        title="Delete item?"
        message="This action cannot be undone."
        confirmText="Delete"
        onConfirm={onConfirm}
        onClose={onClose}
      />
    )

    expect(screen.getByText('Delete item?')).toBeTruthy()
    expect(screen.getByText('This action cannot be undone.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  test('uses the default confirmation label', () => {
    render(<ConfirmationDialog open title="Continue?" message="Are you sure?" />)
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeTruthy()
  })

  test('updates displayed content when opened with new props', () => {
    const { rerender } = render(
      <ConfirmationDialog open={false} title="Old title" message="Old message" />
    )

    rerender(
      <ConfirmationDialog open title="New title" message="New message" confirmText="Proceed" />
    )

    expect(screen.getByText('New title')).toBeTruthy()
    expect(screen.getByText('New message')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Proceed' })).toBeTruthy()
  })
})

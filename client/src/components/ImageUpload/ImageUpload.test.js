import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import ImageUpload from './ImageUpload'

jest.mock('mui-file-dropzone', () => ({
  DropzoneDialog: (props) => (
    <div data-testid="dropzone" data-open={String(props.open)}>
      <span>{props.dialogTitle}</span>
      <span>{props.dropzoneText}</span>
      <button onClick={props.onClose}>Close</button>
      <button onClick={() => props.onChange(['selected-file'])}>Select file</button>
      <button onClick={() => props.onSave(['selected-file'])}>Save</button>
      <button onClick={() => props.onDelete('selected-file')}>Delete file</button>
      <button onClick={() => props.onAlert('test alert')}>Alert</button>
      <button onClick={() => props.getFileAddedMessage()}>Added message</button>
      <button onClick={() => props.getFileRemovedMessage()}>Removed message</button>
      <button onClick={() => props.getDropRejectMessage()}>Reject message</button>
      <button onClick={() => props.getFileLimitExceedMessage()}>Limit message</button>
      <span data-testid="config">
        {JSON.stringify({
          filesLimit: props.filesLimit,
          maxFileSize: props.maxFileSize,
          acceptedFiles: props.acceptedFiles,
          showFileNames: props.showFileNames,
          showFileNamesInPreview: props.showFileNamesInPreview,
        })}
      </span>
    </div>
  ),
}))

describe('ImageUpload', () => {
  const setup = (overrides = {}) => {
    const props = {
      text: 'Drop an image here',
      show: true,
      toggle: jest.fn(),
      btnClass: 'upload-button',
      buttonText: 'Upload image',
      handleFile: jest.fn(),
      handleDelete: jest.fn(),
      handleSubmit: jest.fn(),
      ...overrides,
    }

    return { ...render(<ImageUpload props={props} />), props }
  }

  test('renders the upload button and opens the dropzone', () => {
    const { props } = setup()

    fireEvent.click(screen.getByRole('button', { name: 'Upload image' }))

    expect(props.toggle).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('dropzone').getAttribute('data-open')).toBe('true')
    expect(screen.getByText('Drop an image here')).toBeTruthy()
    expect(screen.getByText('Preview your image')).toBeTruthy()
  })

  test('passes file selection, save, delete, and close callbacks through', () => {
    const { props } = setup()

    fireEvent.click(screen.getByRole('button', { name: 'Select file' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete file' }))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    expect(props.handleFile).toHaveBeenCalledWith(['selected-file'])
    expect(props.handleSubmit).toHaveBeenCalledWith(['selected-file'])
    expect(props.handleDelete).toHaveBeenCalledWith('selected-file')
    expect(props.toggle).toHaveBeenCalledTimes(1)
  })

  test('configures file limits, accepted types, and preview options', () => {
    setup()

    expect(JSON.parse(screen.getByTestId('config').textContent)).toEqual({
      filesLimit: 1,
      maxFileSize: 5000000,
      acceptedFiles: ['image/jpeg', 'image/png'],
      showFileNames: false,
      showFileNamesInPreview: false,
    })
  })

  test('provides the configured file messages and handles alerts', () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {})
    setup()

    fireEvent.click(screen.getByRole('button', { name: 'Alert' }))
    expect(log).toHaveBeenCalledWith({ alert: 'test alert' })

    fireEvent.click(screen.getByRole('button', { name: 'Added message' }))
    fireEvent.click(screen.getByRole('button', { name: 'Removed message' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reject message' }))
    fireEvent.click(screen.getByRole('button', { name: 'Limit message' }))

    expect(screen.getByText('Drop an image here')).toBeTruthy()
    expect(log).toHaveBeenCalledTimes(1)
    log.mockRestore()
  })

  test('passes a closed state to the dropzone', () => {
    setup({ show: false })

    expect(screen.getByTestId('dropzone').getAttribute('data-open')).toBe('false')
  })
})

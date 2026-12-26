import React from 'react'
import { render, screen } from '@testing-library/react'
import Video from './Video'

jest.mock('assets/images/loadingblue.gif', () => 'loadingblue.gif')
jest.mock('customHooks/useClasses', () => () => ({ video: 'video' }))

describe('Video', () => {
  test('shows the waiting image when no active stream is available', () => {
    const { rerender } = render(<Video />)

    expect(screen.getByRole('img', { name: 'Waiting for opponent' }).getAttribute('src')).toBe(
      'loadingblue.gif'
    )

    rerender(<Video stream={{ active: false }} />)

    expect(screen.getByRole('img', { name: 'Waiting for opponent' })).toBeTruthy()
  })

  test('renders an active video and attaches its stream', () => {
    const stream = { active: true }
    const { container } = render(<Video stream={stream} />)
    const video = container.querySelector('video')

    expect(video).toBeTruthy()
    expect(video.srcObject).toBe(stream)
    expect(video.autoplay).toBe(true)
    expect(video.playsInline).toBe(true)
  })
})

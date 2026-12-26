import { act, renderHook } from '@testing-library/react'
import useBattleMediaControls from './useBattleMediaControls'

describe('useBattleMediaControls', () => {
  test('toggles the video track and video icon state', () => {
    const videoTrack = { enabled: true }
    const streamRef = { current: { getVideoTracks: () => [videoTrack] } }
    let icons = { video: true, audio: true }
    const setIcons = (update) => {
      icons = update(icons)
    }

    const { result } = renderHook(() => useBattleMediaControls({ streamRef, setIcons }))

    act(() => result.current.toggleVideo())
    expect(videoTrack.enabled).toBe(false)
    expect(icons).toEqual({ video: false, audio: true })

    act(() => result.current.toggleVideo())
    expect(videoTrack.enabled).toBe(true)
    expect(icons).toEqual({ video: true, audio: true })
  })

  test('toggles the audio track and audio icon state', () => {
    const audioTrack = { enabled: true }
    const streamRef = { current: { getAudioTracks: () => [audioTrack] } }
    let icons = { video: true, audio: true }
    const setIcons = (update) => {
      icons = update(icons)
    }

    const { result } = renderHook(() => useBattleMediaControls({ streamRef, setIcons }))

    act(() => result.current.toggleAudio())
    expect(audioTrack.enabled).toBe(false)
    expect(icons).toEqual({ video: true, audio: false })

    act(() => result.current.toggleAudio())
    expect(audioTrack.enabled).toBe(true)
    expect(icons).toEqual({ video: true, audio: true })
  })

  test('safely handles missing streams and tracks', () => {
    const setIcons = jest.fn()
    const { result, rerender } = renderHook(
      ({ streamRef }) => useBattleMediaControls({ streamRef, setIcons }),
      { initialProps: { streamRef: { current: null } } }
    )

    act(() => {
      result.current.toggleVideo()
      result.current.toggleAudio()
    })
    rerender({ streamRef: { current: { getVideoTracks: () => [], getAudioTracks: () => [] } } })
    act(() => {
      result.current.toggleVideo()
      result.current.toggleAudio()
    })

    expect(setIcons).not.toHaveBeenCalled()
  })

  test('safely handles streams without audio tracks', () => {
    const streamRef = { current: { getAudioTracks: () => [] } }
    const setIcons = jest.fn()
    const { result } = renderHook(() => useBattleMediaControls({ streamRef, setIcons }))

    act(() => result.current.toggleAudio())

    expect(setIcons).not.toHaveBeenCalled()
  })
})

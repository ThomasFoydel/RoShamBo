import { renderHook } from '@testing-library/react'
import useAutoScroll from './useAutoScroll'

describe('useAutoScroll', () => {
  test('scrolls the container to the last item when items change', () => {
    const lastItem = {
      getBoundingClientRect: () => ({ top: 180 }),
    }
    const container = {
      scrollTop: 20,
      getBoundingClientRect: () => ({ top: 100 }),
      querySelector: jest.fn(() => lastItem),
    }
    const scrollRef = { current: container }

    const { rerender } = renderHook(({ items }) => useAutoScroll(scrollRef, items), {
      initialProps: { items: [] },
    })

    expect(container.scrollTop).toBe(100)
    expect(container.querySelector).toHaveBeenCalledWith('li:last-child')

    container.scrollTop = 100
    rerender({ items: ['message'] })

    expect(container.scrollTop).toBe(180)
  })

  test('safely handles a missing container or last item', () => {
    const scrollRef = { current: null }
    const { rerender } = renderHook(({ items }) => useAutoScroll(scrollRef, items), {
      initialProps: { items: [] },
    })

    scrollRef.current = {
      scrollTop: 0,
      querySelector: () => null,
      getBoundingClientRect: () => ({ top: 0 }),
    }
    expect(() => rerender({ items: ['message'] })).not.toThrow()
  })
})

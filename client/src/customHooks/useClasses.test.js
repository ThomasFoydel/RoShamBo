import { renderHook } from '@testing-library/react'
import { css } from '@emotion/css'
import useClasses from './useClasses'
import theme from 'theme/Theme'

describe('useClasses', () => {
  test('converts a static styles object into CSS class names', () => {
    const styles = {
      container: { display: 'flex', flexDirection: 'column' },
      title: { color: 'red' },
    }

    const { result } = renderHook(() => useClasses(styles))

    expect(result.current).toEqual({
      container: css(styles.container),
      title: css(styles.title),
    })
  })

  test('passes the theme to a styles function', () => {
    const styles = jest.fn((currentTheme) => ({
      heading: { color: currentTheme.palette.primary.main },
    }))

    const { result } = renderHook(() => useClasses(styles))

    expect(styles).toHaveBeenCalledWith(theme)
    expect(result.current.heading).toBe(
      css({
        color: theme.palette.primary.main,
      })
    )
  })

  test('memoizes classes while the styles reference remains unchanged', () => {
    const styles = { container: { padding: 2 } }
    const { result, rerender } = renderHook(() => useClasses(styles))
    const firstResult = result.current

    rerender()

    expect(result.current).toBe(firstResult)
  })

  test('recomputes classes when the styles reference changes', () => {
    const firstStyles = { container: { color: 'red' } }
    const secondStyles = { container: { color: 'blue' } }
    let styles = firstStyles

    const { result, rerender } = renderHook(() => useClasses(styles))
    const firstResult = result.current

    styles = secondStyles
    rerender()

    expect(result.current).not.toBe(firstResult)
    expect(result.current.container).toBe(css(secondStyles.container))
  })

  test('returns an empty object for empty styles', () => {
    const { result } = renderHook(() => useClasses({}))

    expect(result.current).toEqual({})
  })
})

import { useEffect } from 'react'

const useAutoScroll = (scrollRef, items) => {
  useEffect(() => {
    const container = scrollRef.current
    const lastItem = container?.querySelector('li:last-child')
    if (!container || !lastItem) return

    const itemRect = lastItem.getBoundingClientRect()
    const containerRect = container.getBoundingClientRect()
    container.scrollTop = itemRect.top - containerRect.top + container.scrollTop
  }, [items])
}

export default useAutoScroll

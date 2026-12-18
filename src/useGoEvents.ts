import { useEffect, useRef } from 'react'
import { eventsEndpoint } from './api'

/**
 * Listens to the server's "something changed" signal and calls onRefresh straight away.
 * Uses fetch so the login token travels in a header. Reconnects with backoff; polling stays as a fallback.
 */
export function useGoEvents(token: string, onRefresh: () => void) {
  const refresh = useRef(onRefresh)
  useEffect(() => { refresh.current = onRefresh }, [onRefresh])

  useEffect(() => {
    let stopped = false
    let controller: AbortController | null = null
    let delay = 2000

    async function connect() {
      controller = new AbortController()
      try {
        const response = await fetch(eventsEndpoint().url, { headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' }, signal: controller.signal })
        if (!response.ok || !response.body) throw new Error('no stream')
        delay = 2000
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        while (!stopped) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          let index = buffer.indexOf('\n\n')
          while (index >= 0) {
            const frame = buffer.slice(0, index)
            buffer = buffer.slice(index + 2)
            if (frame.includes('event:refresh') || frame.includes('event: refresh')) refresh.current()
            index = buffer.indexOf('\n\n')
          }
        }
      } catch { /* fall through to reconnect */ }
      if (!stopped) {
        window.setTimeout(() => void connect(), delay)
        delay = Math.min(delay * 2, 30000)
      }
    }

    const start = window.setTimeout(() => void connect(), 0)
    return () => { stopped = true; window.clearTimeout(start); controller?.abort() }
  }, [token])
}

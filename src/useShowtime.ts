import { useEffect, useReducer } from 'react'
import type { Action } from './Modal'
import type { Show, Receipt } from './lib'

// Polling handles inventory changes. Local deadlines must also expire between polls.
export function useShowtime(events: Show[], receipts: Receipt[], dialog?: Action) {
  const [, refresh] = useReducer((value: number) => value + 1, 0)
  const renderedAt = Date.now()
  useEffect(() => {
    const dates = [...events, ...receipts].map((item) => item.date)
    if (dialog?.kind === 'Book tickets') dates.push(dialog.show.date)
    if (dialog?.kind === 'Cancel booking') dates.push(dialog.receipt.date)
    const next = dates.reduce((nearest, date) => {
      const time = Date.parse(date)
      return time > renderedAt ? Math.min(time, nearest) : nearest
    }, Infinity)
    // The inventory poll will reschedule distant events. Avoid overflowing browser timers.
    const delay = next - Date.now()
    const timer = delay <= 60000 ? window.setTimeout(refresh, Math.max(0, delay)) : undefined
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [events, receipts, dialog, renderedAt])
}

import { useSearchParams } from 'react-router'

export const PERIODS = [7, 30, 90] as const

// The period ("last 30 days") lives in the address (?days=30), so it survives a reload and moving
// between admin pages, and a link can be shared.
export function usePeriod(): [number, (days: number) => void] {
  const [params, setParams] = useSearchParams()
  const raw = Number(params.get('days'))
  const days = (PERIODS as readonly number[]).includes(raw) ? raw : 30
  const setDays = (d: number) => setParams((p) => { p.set('days', String(d)); return p }, { replace: true })
  return [days, setDays]
}

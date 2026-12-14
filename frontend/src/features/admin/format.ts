// Numbers and dates the way people read them. The backend sends money as strings (exact decimals).

export const money = (usd: string | number | null | undefined, digits?: number): string => {
  const n = Number(usd ?? 0)
  if (n === 0) return '$0'
  const d = digits ?? (n !== 0 && Math.abs(n) < 0.01 ? 4 : 2) // tiny per-message costs keep 4 places
  return `$${n.toFixed(d)}`
}

export const count = (n: number): string => n.toLocaleString()

export const percent = (part: number, whole: number): string => (whole ? `${Math.round((part / whole) * 100)}%` : '0%')

export function when(iso: string | null | undefined): string {
  if (!iso) return 'Never'
  const d = new Date(iso)
  const today = new Date()
  const time = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === today.toDateString()) return `Today ${time}`
  const yesterday = new Date(today.getTime() - 86_400_000)
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday ${time}`
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ` ${time}`
}

export const modelLabel = (model: string | null | undefined): string =>
  !model ? '—' : model.startsWith('gemini') ? 'Large model' : 'Small model'

export const STATUS_TEXT: Record<string, string> = {
  answered: 'Answered', blocked_input: 'Blocked', blocked_output: 'Answer withheld', error: 'Error',
}

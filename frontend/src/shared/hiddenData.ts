// The backend replaces personal details with markers such as [PAN_NUMBER]. These helpers turn
// the markers into words people understand.

const MARKER = /\[([A-Z][A-Z_]+)\]/g

const NAMES: Record<string, string> = {
  PAN_NUMBER: 'PAN', AADHAAR_NUMBER: 'Aadhaar number', EMAIL: 'Email', PHONE: 'Phone number',
  CARD_NUMBER: 'Card number', IP_ADDRESS: 'IP address', PASSWORD: 'Password', OTP: 'One-time code',
  API_KEY: 'API key', AWS_KEY: 'AWS key', GITHUB_TOKEN: 'GitHub token', GOOGLE_API_KEY: 'Google API key',
  JWT_TOKEN: 'Login token', PRIVATE_KEY: 'Private key', US_SSN: 'US SSN', UK_NINO: 'UK NI number',
  IBAN: 'IBAN', CRYPTO_WALLET: 'Crypto wallet',
}

export function hiddenName(type: string): string {
  const known = NAMES[type]
  if (known) return known
  const words = type.toLowerCase().replace(/_/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// "My PAN is [PAN_NUMBER]." → ['My PAN is ', { type: 'PAN_NUMBER' }, '.']
export function splitMarkers(text: string): (string | { type: string })[] {
  const parts: (string | { type: string })[] = []
  let last = 0
  for (const match of text.matchAll(MARKER)) {
    const type = match[1] ?? ''
    if (match.index > last) parts.push(text.slice(last, match.index))
    parts.push({ type })
    last = match.index + match[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

// The real values behind the markers, found by lining the masked text up with what was typed:
// ("My PAN is [PAN_NUMBER].", "My PAN is ABCDE1234F.") → ['ABCDE1234F']. null when they don't line up.
// Only used in the sender's own browser, for the question they just typed; nothing is stored or sent.
export function typedValues(masked: string, typed: string): string[] | null {
  const parts = splitMarkers(masked)
  const values: string[] = []
  let pos = 0
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]
    if (typeof part === 'string') {
      if (!typed.startsWith(part, pos)) return null
      pos += part.length
      continue
    }
    const next = parts[i + 1]
    const end = typeof next === 'string' ? typed.indexOf(next, pos + 1) : next ? -1 : typed.length
    if (end <= pos) return null // two markers in a row, or no match: can't tell where one value ends
    values.push(typed.slice(pos, end))
    pos = end
  }
  return pos === typed.length ? values : null
}

// Each kind of hidden detail once, in the order it appears
export function hiddenTypes(text: string): string[] {
  return [...new Set([...text.matchAll(MARKER)].map((m) => m[1] ?? ''))]
}

// The model's id in words people use
export function modelName(model: string | null | undefined): string | null {
  if (!model) return null
  return model.startsWith('gemini') ? 'Large model' : 'Small model'
}

// For one-line places (chat titles): "My PAN is [PAN_NUMBER]" → "My PAN is [PAN]"
export function plainText(text: string): string {
  return text.replace(MARKER, (_, type: string) => `[${hiddenName(type)}]`)
}

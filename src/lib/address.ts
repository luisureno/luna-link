export const STATES: Record<string, string> = {
  Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE', 'District of Columbia': 'DC',
  Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA', Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME',
  Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN', Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV',
  'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK',
  Oregon: 'OR', Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT',
  Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY',
}

export interface Parts {
  street: string
  city: string
  state: string
}

/** "1 Main St, Phoenix, AZ" in three boxes. A ZIP code stays with the state. */
export function splitAddress(address: string): Parts {
  const parts = address.split(',').map(part => part.trim()).filter(Boolean)
  // "AZ, 85007" is one thing
  if (parts.length > 2 && /^\d{5}(-\d{4})?$/.test(parts.at(-1)!)) parts.push(parts.splice(-2).join(' '))
  if (parts.length < 2) return { street: parts[0] ?? '', city: '', state: '' }
  if (parts.length === 2) return /^[A-Za-z]{2}( \d{5}(-\d{4})?)?$/.test(parts[1]) ? { street: parts[0], city: '', state: parts[1] } : { street: parts[0], city: parts[1], state: '' }
  return { street: parts.slice(0, -2).join(', '), city: parts.at(-2)!, state: parts.at(-1)! }
}

/** Empty without a street: a city alone is not an address. */
export function joinAddress({ street, city, state }: Parts): string {
  return street.trim() ? [street, city, state].map(part => part.trim()).filter(Boolean).join(', ') : ''
}

const LONG_STATES = new Map(Object.entries(STATES).map(([name, short]) => [name.toLowerCase(), short]))

/** "phoenix" and "Arizona 85007" is "Phoenix, AZ". Empty without a city. */
export function townName(city: string, state: string): string {
  const typed = city.trim().replace(/\s+/g, ' ')
  // "McAllen" is left as it is. "PHOENIX" and "phoenix" are not.
  const oneCase = typed === typed.toLowerCase() || typed === typed.toUpperCase()
  const name = oneCase ? typed.toLowerCase().replace(/(^|[\s-])\p{L}/gu, letter => letter.toUpperCase()) : typed
  const plain = state.replace(/\d{5}(-\d{4})?/, '').replace(/\./g, '').trim()
  const short = LONG_STATES.get(plain.toLowerCase()) ?? (/^[a-z]{2}$/i.test(plain) ? plain.toUpperCase() : '')
  return name && [name, short].filter(Boolean).join(', ')
}

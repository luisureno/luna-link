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

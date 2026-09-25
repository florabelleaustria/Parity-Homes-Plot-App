// Google Maps links for a typed address — no API key needed.

/** Opens the address in Google Maps (the app on phones, the site elsewhere). */
export function mapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`
}

/** Keyless embeddable map centred on the address. */
export function mapsEmbedUrl(address: string): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(address.trim())}&z=17&output=embed`
}

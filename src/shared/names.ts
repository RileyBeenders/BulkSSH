// A name typed by the user, on one line and without control characters.
export const cleanName = (v: unknown, max: number): string =>
  typeof v === 'string'
    ? v
        .replace(/[\x00-\x1f\x7f-\x9f]+/g, ' ')
        .trim()
        .slice(0, max)
        .trim()
    : ''

// "Dev" -> "Dev 2" when the name is taken.
export function uniqueName(name: string, taken: readonly string[]): string {
  const used = new Set(taken.map((n) => n.toLowerCase()))
  if (!used.has(name.toLowerCase())) return name
  for (let n = 2; ; n++) if (!used.has(`${name} ${n}`.toLowerCase())) return `${name} ${n}`
}

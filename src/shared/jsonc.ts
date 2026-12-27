// JSON with comments and trailing commas, as Windows Terminal writes it.
// Strings are matched first, so text such as "https://…" is left alone.
export function parseJsonc(text: string): unknown {
  const noComments = text
    .replace(/^\uFEFF/, '')
    .replace(/("(?:\\.|[^"\\])*")|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g, (_m, str?: string) => str ?? ' ')
  return JSON.parse(noComments.replace(/("(?:\\.|[^"\\])*")|,(\s*[}\]])/g, (_m, str?: string, end?: string) => str ?? end ?? ''))
}

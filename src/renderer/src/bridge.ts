// The preload bridge. Undefined when the renderer is opened in a plain browser
// (dev preview), in which case the UI renders but cannot connect.
export const bridge = window.bulkssh

export function errorMessage(err: unknown): string {
  // Electron prefixes errors thrown in ipcMain handlers; keep only the message.
  const msg = err instanceof Error ? err.message : String(err)
  return msg.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}

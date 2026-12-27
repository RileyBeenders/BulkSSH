import { timingSafeEqual } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { Server, utils, type ParsedKey, type PseudoTtyInfo, type WindowChangeInfo } from 'ssh2'

// A tiny in-process SSH server for tests. Its shell sends "welcome\r\n" and
// then echoes every input chunk back prefixed with "echo:".

// One step of a login that needs several, in order.
export type LoginStep =
  | { method: 'password' | 'publickey' }
  // Asks the questions one at a time, each in its own request.
  | { method: 'keyboard-interactive'; questions: Array<{ prompt: string; answer: string }> }

export interface TestServer {
  port: number
  // Every password and answer clients sent, in order.
  received: string[]
  ptys: PseudoTtyInfo[]
  resizes: WindowChangeInfo[]
  // Ends every client connection, like a network drop or device reboot.
  dropAll: () => void
  close: () => Promise<void>
}

export interface TestServerOptions {
  username: string
  password?: string
  // OpenSSH-format public key line accepted for publickey auth.
  publicKey?: string
  // Require all of these in order; without it any one accepted method is enough.
  steps?: LoginStep[]
}

// ssh2's generateKeyPairSync('ed25519') emits a malformed key about 1 time in
// 200 (OpenSSH's ssh-keygen rejects those too), so retry until it parses.
export function generateKeys(options?: { passphrase: string; cipher: string; rounds: number }) {
  for (;;) {
    const keys = options ? utils.generateKeyPairSync('ed25519', options) : utils.generateKeyPairSync('ed25519')
    if (!(utils.parseKey(keys.private, options?.passphrase) instanceof Error)) return keys
  }
}

export async function startTestServer(opts: TestServerOptions): Promise<TestServer> {
  const hostKey = generateKeys().private
  const allowedKey = opts.publicKey ? (utils.parseKey(opts.publicKey) as ParsedKey) : null
  const ptys: PseudoTtyInfo[] = []
  const resizes: WindowChangeInfo[] = []
  const received: string[] = []

  const clients = new Set<{ end: () => void }>()
  const server = new Server({ hostKeys: [hostKey] }, (client) => {
    clients.add(client)
    client.on('close', () => clients.delete(client))
    client.on('error', () => {})
    const steps = opts.steps ?? []
    let done = 0
    client.on('authentication', (ctx) => {
      if (ctx.username !== opts.username) return ctx.reject()
      const step = steps[done]
      if (step && ctx.method !== step.method) return ctx.reject([step.method])
      const accept = (): void => {
        if (++done >= steps.length) ctx.accept()
        else ctx.reject([steps[done].method], true)
      }
      if (ctx.method === 'password') received.push(ctx.password)
      if (ctx.method === 'password' && opts.password !== undefined && ctx.password === opts.password) {
        return accept()
      }
      if (ctx.method === 'keyboard-interactive' && step?.method === 'keyboard-interactive') {
        const ask = (i: number, ok: boolean): void => {
          if (i === step.questions.length) return ok ? accept() : ctx.reject([step.method])
          const { prompt, answer } = step.questions[i]
          ctx.prompt([{ prompt, echo: false }], (answers) => {
            received.push(...answers)
            ask(i + 1, ok && answers[0] === answer)
          })
        }
        return ask(0, true)
      }
      if (ctx.method === 'publickey' && allowedKey) {
        const wanted = allowedKey.getPublicSSH()
        if (ctx.key.algo !== allowedKey.type || !sameBytes(ctx.key.data, wanted)) return ctx.reject()
        if (!ctx.signature) return ctx.accept()
        if (allowedKey.verify(ctx.blob!, ctx.signature, ctx.hashAlgo) === true) return accept()
        return ctx.reject()
      }
      ctx.reject(['password', 'publickey'])
    })
    client.on('ready', () => {
      client.on('session', (accept) => {
        const session = accept()
        session.on('pty', (accept, _reject, info) => {
          ptys.push(info)
          accept?.()
        })
        session.on('window-change', (accept, _reject, info) => {
          resizes.push(info)
          accept?.()
        })
        session.on('exec', (accept, _reject, info) => {
          const channel = accept()
          const [name, arg] = info.command.split(' ')
          if (name === 'hang') return
          if (name === 'exit') {
            channel.write('bye\n')
            channel.stderr.write('oops\n')
            channel.exit(Number(arg))
          } else if (name === 'big') {
            channel.write('x'.repeat(Number(arg)))
            channel.exit(0)
          } else {
            channel.write(`ran:${info.command}`)
            channel.exit(0)
          }
          channel.end()
        })
        session.on('shell', (accept) => {
          const channel = accept()
          channel.write('welcome\r\n')
          channel.on('data', (d: Buffer) => channel.write(`echo:${d.toString()}`))
        })
      })
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return {
    port,
    received,
    ptys,
    resizes,
    dropAll: () => {
      for (const c of clients) c.end()
    },
    close: () => new Promise((resolve) => server.close(() => resolve()))
  }
}

function sameBytes(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function waitFor(check: () => boolean, timeoutMs = 5000): Promise<void> {
  const start = Date.now()
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error('Timed out waiting for condition')
    await new Promise((r) => setTimeout(r, 10))
  }
}

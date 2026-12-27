import type { AnyAuthMethod, AuthenticationType, Prompt } from 'ssh2'
import type { ServerSecret } from '@shared/device'
import { LoginFailed } from './types'

export interface LoginCredentials {
  privateKey?: Buffer
  // Unlocks the key file on this computer; never sent to the server.
  keyPassphrase?: string
  password?: string
  // A passphrase the server itself asks for.
  passphrase?: string
}

type PromptKind = ServerSecret | 'other'

const MAX_PROMPT_CHARS = 80

// Decides what to send during one SSH login. Servers can ask for several
// things in a row (a key, then a password; a password, then a passphrase), so
// each step is picked from the methods the server says it still accepts.
// When it asks for something we don't have, `failure()` says what, so the
// user can be asked for it.
export class SshLogin {
  private started = false
  // Methods tried since the last accepted step.
  private readonly tried = new Set<AuthenticationType>()
  // Secrets the server has already accepted, and those sent in the current
  // attempt with the kind of question each one answered.
  private readonly accepted = new Set<ServerSecret>()
  private readonly sending = new Map<ServerSecret, PromptKind>()
  private steps = 0
  private secretSent = false
  private missing: { secret: ServerSecret; question?: string } | null = null
  private keyMissing = false

  constructor(
    private readonly username: string,
    private readonly creds: LoginCredentials,
    // Called when a question can't be answered; the login should be ended.
    private readonly onStuck: () => void
  ) {}

  // The next method to try, or false to give up. `methods` is what the server
  // still accepts; `partial` means the previous step was accepted but more is needed.
  next(methods: readonly AuthenticationType[] | null, partial: boolean | null): AnyAuthMethod | false {
    const { username, creds } = this
    if (!this.started) {
      this.started = true
      return { type: 'none', username }
    }
    if (partial) {
      this.steps++
      for (const secret of this.sending.keys()) this.accepted.add(secret)
      const keyTried = this.tried.has('publickey')
      this.tried.clear()
      if (keyTried) this.tried.add('publickey')
    }
    this.sending.clear()

    const offered = (m: AuthenticationType): boolean => !methods?.length || methods.includes(m)
    // Questions first when there is a passphrase: only they can carry both
    // secrets, and a failed plain-password attempt may count against the user.
    const order: AuthenticationType[] =
      creds.passphrase !== undefined
        ? ['publickey', 'keyboard-interactive', 'password']
        : ['publickey', 'password', 'keyboard-interactive']

    for (const type of order) {
      if (this.tried.has(type) || !offered(type)) continue
      if (type === 'publickey' && creds.privateKey) {
        this.tried.add(type)
        return { type, username, key: creds.privateKey, passphrase: creds.keyPassphrase }
      }
      if (type === 'password') {
        const password = this.take('password')
        if (password === undefined) continue
        this.tried.add(type)
        return { type, username, password }
      }
      // After an accepted step, let the server ask even with nothing left to
      // send: its question tells us what is missing.
      if (type === 'keyboard-interactive' && (this.steps > 0 || this.hasUnused())) {
        this.tried.add(type)
        return {
          type,
          username,
          prompt: (_name, _instructions, _lang, prompts, finish) => {
            const answers = this.answer(prompts)
            if (answers) finish(answers)
            else this.onStuck()
          }
        }
      }
    }

    if (this.steps > 0 && methods?.length) {
      if (methods.includes('password') && !this.tried.has('password')) {
        if (creds.password === undefined) this.missing = { secret: 'password' }
        else if (creds.passphrase === undefined) this.missing = { secret: 'passphrase' }
      } else if (methods.includes('publickey') && !creds.privateKey) this.keyMissing = true
    }
    return false
  }

  // Answers to the server's questions, or null when one can't be answered.
  answer(prompts: readonly Prompt[]): string[] | null {
    const answers: string[] = []
    for (const { prompt } of prompts) {
      const kind = promptKind(prompt)
      const answer = this.take(kind)
      if (answer === undefined) {
        this.missing = this.whatIsMissing(kind, prompt)
        return null
      }
      answers.push(answer)
    }
    return answers
  }

  failure(): LoginFailed {
    if (this.missing) {
      const { secret, question } = this.missing
      const what = question ? `“${question}”` : `a ${secret}`
      return new LoginFailed(`This device also asks for ${what}`, { wants: secret })
    }
    if (this.keyMissing) {
      return new LoginFailed('This device also needs a private key: edit it and choose a private key file')
    }
    return new LoginFailed('Authentication failed', { secretRejected: this.secretSent })
  }

  // The secret for a question. If the one it names was never given (people and
  // servers mix up "password" and "passphrase") the other one is used instead.
  // Each secret answers one question per attempt.
  private take(kind: PromptKind): string | undefined {
    const free = (s: ServerSecret): boolean => this.isUnused(s) && !this.sending.has(s)
    let pick: ServerSecret | undefined
    if (kind === 'other') pick = SERVER_SECRETS.find(free)
    else if (free(kind)) pick = kind
    else if (this.creds[kind] === undefined || this.accepted.has(kind)) pick = [otherSecret(kind)].find(free)
    if (!pick) return undefined
    this.sending.set(pick, kind)
    this.secretSent = true
    return this.creds[pick]
  }

  private whatIsMissing(kind: PromptKind, prompt: string): SshLogin['missing'] {
    const { creds } = this
    if (kind === 'other') {
      const secret = creds.passphrase === undefined ? 'passphrase' : creds.password === undefined ? 'password' : null
      return secret && { secret, question: cleanPrompt(prompt) || undefined }
    }
    if (creds[kind] === undefined) return { secret: kind }
    // The same question again in one attempt: the answer was wrong.
    if (this.sending.get(kind) === kind) return null
    const other = otherSecret(kind)
    return creds[other] === undefined ? { secret: other } : null
  }

  private isUnused(secret: ServerSecret): boolean {
    return this.creds[secret] !== undefined && !this.accepted.has(secret)
  }

  private hasUnused(): boolean {
    return SERVER_SECRETS.some((s) => this.isUnused(s))
  }
}

const SERVER_SECRETS: readonly ServerSecret[] = ['password', 'passphrase']

const otherSecret = (secret: ServerSecret): ServerSecret => (secret === 'password' ? 'passphrase' : 'password')

export function promptKind(prompt: string): PromptKind {
  if (/pass[\s-]?phrase/i.test(prompt)) return 'passphrase'
  if (/password/i.test(prompt)) return 'password'
  return 'other'
}

// The text comes from the server and is shown in the UI and the terminal, so
// control characters (escape sequences) are removed.
function cleanPrompt(prompt: string): string {
  return prompt
    .replace(/[\x00-\x20\x7f-\x9f]+/g, ' ')
    .trim()
    .replace(/\s*:$/, '')
    .slice(0, MAX_PROMPT_CHARS)
}

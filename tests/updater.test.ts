import { describe, expect, it, vi } from 'vitest'
import { Updater, type UpdateEngine } from '../src/main/updater'
import type { UpdateState } from '../src/shared/update'

function setup(engine: Partial<UpdateEngine> = {}, deps: { packaged?: boolean; portable?: boolean } = {}) {
  const states: UpdateState[] = []
  let emitError: (err: Error) => void = () => undefined
  const full = {
    check: vi.fn(async () => '2.1.0' as string | null),
    download: vi.fn(async () => undefined),
    installAndRestart: vi.fn(),
    onError: (l: (err: Error) => void) => void (emitError = l),
    ...engine
  }
  const openDownloadPage = vi.fn()
  const updater = new Updater({
    engine: full,
    packaged: deps.packaged ?? true,
    portable: deps.portable ?? false,
    openDownloadPage,
    onState: (s) => states.push(s)
  })
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  return { updater, states, engine: full, openDownloadPage, emitError: (e: Error) => emitError(e) }
}

describe('Updater', () => {
  it('reports the newest version, downloads it, then installs and restarts', async () => {
    const { updater, states, engine } = setup({
      download: vi.fn(async (onPercent) => [0.2, 40.1, 40.9, 100].forEach(onPercent))
    })
    await updater.check()
    expect(updater.getState()).toEqual({ phase: 'available', version: '2.1.0', manual: false })
    expect(engine.download).not.toHaveBeenCalled()

    await updater.install()
    expect(states.map((s) => (s.phase === 'downloading' ? s.percent : s.phase))).toEqual([
      'checking', 'available', 0, 40, 100, 'installing'
    ])
    expect(engine.installAndRestart).toHaveBeenCalledOnce()
  })

  it('says so when there is nothing newer, and then refuses to install', async () => {
    const { updater, engine } = setup({ check: async () => null })
    await updater.check()
    expect(updater.getState()).toEqual({ phase: 'current' })
    await updater.install()
    expect(engine.download).not.toHaveBeenCalled()
  })

  it('never installs after a failed or damaged download', async () => {
    const damaged = Object.assign(new Error('sha512'), { code: 'ERR_CHECKSUM_MISMATCH' })
    const { updater, engine } = setup({ download: () => Promise.reject(damaged) })
    await updater.check()
    await updater.install()
    expect(updater.getState()).toMatchObject({ phase: 'error', message: expect.stringContaining('damaged') })
    expect(engine.installAndRestart).not.toHaveBeenCalled()
  })

  it('can check again after a failed check', async () => {
    const check = vi.fn<UpdateEngine['check']>().mockRejectedValueOnce(new Error('offline')).mockResolvedValue('2.1.0')
    const { updater } = setup({ check })
    await updater.check()
    expect(updater.getState().phase).toBe('error')
    await updater.check()
    expect(updater.getState().phase).toBe('available')
  })

  it('ignores a second check or install while one is running', async () => {
    let finish = (): void => undefined
    const { updater, engine } = setup({ download: vi.fn(() => new Promise<void>((r) => (finish = r))) })
    await Promise.all([updater.check(), updater.check()])
    expect(engine.check).toHaveBeenCalledOnce()
    const first = updater.install()
    await updater.install()
    await updater.check()
    finish()
    await first
    expect(engine.download).toHaveBeenCalledOnce()
    expect(engine.check).toHaveBeenCalledOnce()
  })

  it('opens the download page for the portable exe', async () => {
    const { updater, engine, openDownloadPage } = setup({}, { portable: true })
    await updater.check()
    expect(updater.getState()).toMatchObject({ manual: true })
    await updater.install()
    expect(openDownloadPage).toHaveBeenCalledOnce()
    expect(engine.download).not.toHaveBeenCalled()
  })

  it('does not check when running from source', async () => {
    const { updater, engine } = setup({}, { packaged: false })
    await updater.check()
    expect(updater.getState().phase).toBe('error')
    expect(engine.check).not.toHaveBeenCalled()
  })

  it('reports an installer that will not start', async () => {
    const { updater, emitError } = setup()
    await updater.check()
    await updater.install()
    emitError(new Error('spawn failed'))
    expect(updater.getState().phase).toBe('error')
  })
})

import { describe, expect, it, vi } from 'vitest'
import { Updater, type UpdateEngine, type UpdaterDeps } from '../src/main/updater'
import type { UpdateState } from '../src/shared/update'

const ALL = ['2.2.0-beta', '2.1.0', '2.1.0-beta', '2.0.0']

function setup(engine: Partial<UpdateEngine> = {}, deps: Partial<UpdaterDeps> = {}) {
  const states: UpdateState[] = []
  let emitError: (err: Error) => void = () => undefined
  const full = {
    listVersions: vi.fn(async () => ALL),
    download: vi.fn(async () => undefined),
    installAndRestart: vi.fn(),
    onError: (l: (err: Error) => void) => void (emitError = l),
    ...engine
  }
  const openDownloadPage = vi.fn()
  let skipped: string | null = null
  const updater = new Updater({
    engine: full,
    currentVersion: '2.0.0',
    betas: () => false,
    skipped: () => skipped,
    setSkipped: (v) => (skipped = v),
    packaged: true,
    portable: false,
    openDownloadPage,
    onState: (s) => states.push(s),
    ...deps
  })
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  return { updater, states, engine: full, openDownloadPage, skipped: () => skipped, emitError: (e: Error) => emitError(e) }
}

describe('Updater', () => {
  it('finds the newest stable version, downloads it, then installs and restarts', async () => {
    const { updater, states, engine } = setup({
      download: vi.fn(async (_v, onPercent) => [0.2, 40.1, 40.9, 100].forEach(onPercent))
    })
    await updater.check()
    expect(updater.getState()).toEqual({ phase: 'ready', latest: '2.1.0', versions: ['2.1.0', '2.0.0'], manual: false, ask: false })
    expect(engine.download).not.toHaveBeenCalled()

    await updater.install('2.1.0')
    expect(states.map((s) => (s.phase === 'downloading' ? s.percent : s.phase))).toEqual([
      'checking', 'ready', 0, 40, 100, 'installing'
    ])
    expect(engine.download).toHaveBeenCalledWith('2.1.0', expect.any(Function))
    expect(engine.installAndRestart).toHaveBeenCalledOnce()
  })

  it('lists betas only when opted in, from the next check on', async () => {
    let betas = false
    const { updater } = setup({}, { betas: () => betas })
    await updater.check()
    await updater.install('2.2.0-beta')
    expect(updater.getState()).toMatchObject({ phase: 'ready', latest: '2.1.0' })

    betas = true
    updater.reset()
    expect(updater.getState()).toEqual({ phase: 'idle' })
    await updater.check()
    expect(updater.getState()).toMatchObject({ latest: '2.2.0-beta', versions: ALL })
  })

  it('moves a beta to its stable release', async () => {
    const { updater } = setup({}, { currentVersion: '2.1.0-beta' })
    await updater.check()
    expect(updater.getState()).toMatchObject({ latest: '2.1.0' })
  })

  it('goes back to an older version only when asked to', async () => {
    const { updater, engine } = setup({}, { currentVersion: '2.1.0' })
    await updater.check()
    expect(updater.getState()).toMatchObject({ latest: null })
    await updater.install('2.0.0')
    expect(engine.download).toHaveBeenCalledWith('2.0.0', expect.any(Function))
    expect(engine.installAndRestart).toHaveBeenCalledOnce()
  })

  it('ignores versions that were not listed, and the installed one', async () => {
    const { updater, engine } = setup()
    await updater.install('2.1.0')
    await updater.check()
    await updater.install('9.9.9')
    await updater.install('2.0.0')
    expect(engine.download).not.toHaveBeenCalled()
  })

  it('never installs after a failed or damaged download', async () => {
    const damaged = Object.assign(new Error('sha512'), { code: 'ERR_CHECKSUM_MISMATCH' })
    const { updater, engine } = setup({ download: () => Promise.reject(damaged) })
    await updater.check()
    await updater.install('2.1.0')
    expect(updater.getState()).toMatchObject({ phase: 'error', message: expect.stringContaining('damaged') })
    expect(engine.installAndRestart).not.toHaveBeenCalled()
  })

  it('explains a rate limit, and can check again after a failed check', async () => {
    const listVersions = vi
      .fn<UpdateEngine['listVersions']>()
      .mockRejectedValueOnce(Object.assign(new Error('no'), { status: 403 }))
      .mockResolvedValue(ALL)
    const { updater } = setup({ listVersions })
    await updater.check()
    expect(updater.getState()).toMatchObject({ phase: 'error', message: expect.stringContaining('limiting') })
    await updater.check()
    expect(updater.getState().phase).toBe('ready')
  })

  it('ignores other requests while a check or download is running', async () => {
    let finish = (): void => undefined
    const { updater, engine } = setup({ download: vi.fn(() => new Promise<void>((r) => (finish = r))) })
    await Promise.all([updater.check(), updater.check()])
    expect(engine.listVersions).toHaveBeenCalledOnce()
    const first = updater.install('2.1.0')
    await updater.install('2.1.0')
    await updater.check()
    updater.reset()
    expect(updater.getState().phase).toBe('downloading')
    finish()
    await first
    expect(engine.download).toHaveBeenCalledOnce()
    expect(engine.listVersions).toHaveBeenCalledOnce()
  })

  it("opens the version's download page for the portable exe", async () => {
    const { updater, engine, openDownloadPage } = setup({}, { portable: true })
    await updater.check()
    await updater.install('2.1.0')
    expect(openDownloadPage).toHaveBeenCalledWith('2.1.0')
    expect(engine.download).not.toHaveBeenCalled()
  })

  it('does not check when running from source', async () => {
    const { updater, engine } = setup({}, { packaged: false })
    await updater.check()
    expect(updater.getState().phase).toBe('error')
    expect(engine.listVersions).not.toHaveBeenCalled()
  })

  it('asks at start until answered with Later, and again at the next start', async () => {
    const { updater, skipped } = setup()
    await updater.check(true)
    expect(updater.getState()).toMatchObject({ latest: '2.1.0', ask: true })
    updater.later()
    expect(updater.getState()).toMatchObject({ latest: '2.1.0', ask: false })
    expect(skipped()).toBeNull()
    await updater.check(true)
    expect(updater.getState()).toMatchObject({ ask: true })
  })

  it('does not ask about a skipped release again, but does about a newer one', async () => {
    let versions = ['2.1.0', '2.0.0']
    const { updater } = setup({ listVersions: async () => versions })
    await updater.check(true)
    updater.skip()
    expect(updater.getState()).toMatchObject({ latest: '2.1.0', ask: false })
    await updater.check(true)
    expect(updater.getState()).toMatchObject({ latest: '2.1.0', ask: false })
    versions = ['2.1.1', ...versions]
    await updater.check(true)
    expect(updater.getState()).toMatchObject({ latest: '2.1.1', ask: true })
  })

  it('does not ask to undo going back to an older version', async () => {
    const { updater, skipped } = setup({}, { currentVersion: '2.1.0' })
    await updater.check()
    await updater.install('2.0.0')
    expect(skipped()).toBe('2.1.0')
  })

  it('remembers nothing when going back fails', async () => {
    const { updater, skipped } = setup({ download: () => Promise.reject(new Error('offline')) }, { currentVersion: '2.1.0' })
    await updater.check()
    await updater.install('2.0.0')
    expect(skipped()).toBeNull()
  })

  it('stays silent when the check at start fails or there is nothing newer', async () => {
    const offline = setup({ listVersions: () => Promise.reject(new Error('offline')) })
    await offline.updater.check(true)
    expect(offline.updater.getState()).toEqual({ phase: 'idle' })
    const current = setup({}, { currentVersion: '2.1.0' })
    await current.updater.check(true)
    expect(current.updater.getState()).toMatchObject({ latest: null, ask: false })
    const source = setup({}, { packaged: false })
    await source.updater.check(true)
    expect(source.states).toEqual([])
  })

  it('reports an installer that will not start', async () => {
    const { updater, emitError } = setup()
    await updater.check()
    await updater.install('2.1.0')
    emitError(new Error('spawn failed'))
    expect(updater.getState().phase).toBe('error')
  })
})

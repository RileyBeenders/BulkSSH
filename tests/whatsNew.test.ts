import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { version } from '../package.json'
import { AppStateStore } from '../src/main/appState'
import { takeWhatsNew } from '../src/main/whatsNew'
import { notesBetween, RELEASE_NOTES } from '../src/shared/whatsNew'

let dir: string
let path: string
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'bulkssh-test-'))
  path = join(dir, 'app-state.json')
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const versions = (notes: { version: string }[]): string[] => notes.map((n) => n.version)

describe('release notes', () => {
  it('has an entry for the version in package.json', () => {
    expect(versions(RELEASE_NOTES)).toContain(version)
  })

  it('includes skipped versions but not older or future ones', () => {
    const notes = ['3.0.0', '2.1.0', '2.0.0', '1.0.0'].map((v) => ({ version: v, changes: [] }))
    expect(versions(notesBetween('1.0.0', '2.1.0', notes))).toEqual(['2.1.0', '2.0.0'])
  })
})

describe('takeWhatsNew', () => {
  it('shows the notes on the first start after an update only', () => {
    writeFileSync(path, JSON.stringify({ lastVersion: '1.0.0' }))
    expect(versions(takeWhatsNew(new AppStateStore(path), '2.0.0', true))).toEqual(['2.0.0'])
    expect(takeWhatsNew(new AppStateStore(path), '2.0.0', true)).toEqual([])
  })

  it('treats existing data without a recorded version as an update from 1.0.0', () => {
    expect(versions(takeWhatsNew(new AppStateStore(path), '2.0.0', true))).toEqual(['2.0.0'])
  })

  it("shows a version's notes in its beta, and not again in the stable release", () => {
    writeFileSync(path, JSON.stringify({ lastVersion: '1.0.0' }))
    expect(versions(takeWhatsNew(new AppStateStore(path), '2.0.0-beta', true))).toEqual(['2.0.0'])
    expect(takeWhatsNew(new AppStateStore(path), '2.0.0', true)).toEqual([])
    expect(takeWhatsNew(new AppStateStore(path), '2.0.0', true)).toEqual([])
  })

  it('stays quiet on a fresh install, but records the version', () => {
    expect(takeWhatsNew(new AppStateStore(path), '2.0.0', false)).toEqual([])
    expect(existsSync(path)).toBe(true)
    expect(takeWhatsNew(new AppStateStore(path), '2.0.0', true)).toEqual([])
  })

  it('does not repeat notes after going back to an older version', () => {
    writeFileSync(path, JSON.stringify({ lastVersion: '2.0.0' }))
    expect(takeWhatsNew(new AppStateStore(path), '1.0.0', true)).toEqual([])
    expect(JSON.parse(readFileSync(path, 'utf8'))).toMatchObject({ lastVersion: '2.0.0' })
    expect(takeWhatsNew(new AppStateStore(path), '2.0.0', true)).toEqual([])
  })

  it('keeps the skipped version when recording a new one, and ignores a bad file', () => {
    writeFileSync(path, JSON.stringify({ lastVersion: '2.0.0', skippedVersion: '2.0.1' }))
    takeWhatsNew(new AppStateStore(path), '2.1.0', true)
    expect(new AppStateStore(path).get()).toEqual({ lastVersion: '2.1.0', skippedVersion: '2.0.1' })
    writeFileSync(path, JSON.stringify({ lastVersion: 7, skippedVersion: 'x' }))
    expect(new AppStateStore(path).get()).toEqual({ lastVersion: null, skippedVersion: null })
  })
})

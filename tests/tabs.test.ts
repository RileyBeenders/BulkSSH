import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_TABS, MAIN_TAB_ID, tabOf } from '@shared/tabs'
import { TabStore } from '../src/main/tabStore'
import { EMPTY_VIEW, toggleMirror, withoutDevices, withoutTile } from '../src/renderer/src/tabView'

describe('TabStore', () => {
  let dir: string
  let path: string
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'bulkssh-tabs-'))
    path = join(dir, 'tabs.json')
  })
  afterEach(() => rmSync(dir, { recursive: true, force: true }))

  it('starts with one tab holding every device', () => {
    const state = new TabStore(path).state()
    expect(state).toEqual(DEFAULT_TABS)
    expect(tabOf(state, 'any')).toBe(MAIN_TAB_ID)
    expect(tabOf(state, 'constructor')).toBe(MAIN_TAB_ID)
  })

  it('moves devices into a new tab and remembers it', () => {
    const store = new TabStore(path)
    store.create(' R&D ', ['a', 'b'])
    const { tabs } = store.state()
    expect(tabs.map((t) => t.name)).toEqual(['Devices', 'R&D'])
    store.move(['a'], MAIN_TAB_ID)
    const saved = new TabStore(path).state()
    expect(saved).toEqual(store.state())
    expect([tabOf(saved, 'a'), tabOf(saved, 'b')]).toEqual([MAIN_TAB_ID, tabs[1].id])
  })

  it('sends devices back to the main tab when theirs closes', () => {
    const store = new TabStore(path)
    store.create('Misc', ['a'])
    store.close(store.state().tabs[1].id)
    expect(store.state()).toEqual(DEFAULT_TABS)
    expect(() => store.close(MAIN_TAB_ID)).toThrow("can't be closed")
  })

  it('checks names and tabs', () => {
    const store = new TabStore(path)
    expect(() => store.create('  ')).toThrow('Give the tab a name')
    store.create('devices')
    const { id } = store.state().tabs[1]
    expect(store.state().tabs[1].name).toBe('devices 2')
    store.rename(id, 'Servers')
    store.rename(id, 'servers')
    expect(store.state().tabs[1].name).toBe('servers')
    expect(() => store.move(['a'], 'nope')).toThrow('Tab not found')
  })

  it('forgets deleted devices, and survives a damaged file', () => {
    const store = new TabStore(path)
    store.create('Misc', ['a', 'b'])
    store.forget(['a', 'x'])
    expect(Object.keys(new TabStore(path).state().members)).toEqual(['b'])
    writeFileSync(path, JSON.stringify({ tabs: [null, { id: 't', name: 5 }, { id: 't', name: 'x' }], members: { a: 'gone', b: 't' } }))
    expect(new TabStore(path).state()).toEqual({ tabs: [...DEFAULT_TABS.tabs, { id: 't', name: 'Tab' }], members: { b: 't' } })
  })
})

describe('turning mirroring on', () => {
  it('ticks every device of the tab when none is ticked', () => {
    const on = toggleMirror(EMPTY_VIEW, ['a', 'b'])
    expect(on.mirrorOn).toBe(true)
    expect([...on.checked]).toEqual(['a', 'b'])
  })

  it('leaves the ticks someone made alone, also when turning it off', () => {
    const picked = { ...EMPTY_VIEW, checked: new Set(['b']) }
    const on = toggleMirror(picked, ['a', 'b', 'c'])
    expect([...on.checked]).toEqual(['b'])
    expect(toggleMirror(on, ['a', 'b', 'c'])).toEqual(picked)
    expect(toggleMirror({ ...EMPTY_VIEW, mirrorOn: true }, ['a']).checked.size).toBe(0)
  })
})

describe('leaving a tab', () => {
  const view = { ...EMPTY_VIEW, activeId: 'a', focusId: 'a', mirrorBeforeFocus: true, checked: new Set(['a', 'b']), selected: new Set(['a']) }

  it('a closed tile keeps its send-to tick', () => {
    expect(withoutTile(view, 'a')).toMatchObject({ activeId: null, focusId: null, mirrorOn: true, checked: view.checked })
    expect(withoutTile(view, 'b')).toEqual(view)
  })

  it('a moved device takes no tick along, so it never joins mirroring by surprise', () => {
    const next = withoutDevices(view, new Set(['a']))
    expect([...next.checked]).toEqual(['b'])
    expect(next.selected.size).toBe(0)
    expect(next.focusId).toBeNull()
  })
})

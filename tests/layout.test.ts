import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  arrange,
  choiceOf,
  DEFAULT_CHOICE,
  dividers,
  keepFirst,
  MAX_STRIPS,
  moveDivider,
  NO_LAYOUTS,
  normalizeNode,
  pageSizeOf,
  removeZone,
  splitZone,
  TEMPLATES,
  zoneCount,
  zoneRects,
  type LayoutNode,
  type LayoutState
} from '@shared/layout'
import { LayoutStore } from '../src/main/layoutStore'

const WIDE = { width: 1260, height: 760 }
const of = (layout: string, n: number, box = WIDE): LayoutNode => arrange(NO_LAYOUTS, { layout, count: null }, n, box, 15)
// Zones per row, from top to bottom.
const rows = (node: LayoutNode): number[] => {
  const tops = zoneRects(node).map((r) => r.y.toFixed(4))
  return [...new Set(tops)].map((y) => tops.filter((t) => t === y).length)
}

// Every point of the screen is in exactly one zone.
function expectFull(node: LayoutNode): void {
  const rects = zoneRects(node)
  expect(rects.reduce((sum, r) => sum + r.w * r.h, 0)).toBeCloseTo(1, 6)
  for (let x = 0.013; x < 1; x += 0.0371) {
    for (let y = 0.017; y < 1; y += 0.0413) {
      expect(rects.filter((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)).toHaveLength(1)
    }
  }
}

describe('templates', () => {
  it.each(TEMPLATES)('%s fills the whole screen for any number of terminals', (layout) => {
    for (const n of [1, 2, 3, 4, 5, 7, 8, 11, 23, 36]) {
      expect(zoneCount(of(layout, n))).toBe(n)
      expectFull(of(layout, n))
    }
  })

  it('splits three terminals into equal strips: columns on a wide screen, rows on a narrow one', () => {
    expect(rows(of('auto', 3))).toEqual([3])
    expect(rows(of('auto', 3, { width: 700, height: 900 }))).toEqual([1, 1, 1])
    for (const r of zoneRects(of('auto', 3))) expect(r.w).toBeCloseTo(1 / 3)
  })

  it('stretches the last row when terminals do not divide evenly', () => {
    expect(rows(of('auto', 5))).toEqual([3, 2])
    expect(rows(of('grid', 3))).toEqual([2, 1])
    expect(zoneRects(of('grid', 3))[2].w).toBe(1)
  })

  it('keeps even numbers even', () => {
    expect(rows(of('auto', 4))).toEqual([2, 2])
    expect(rows(of('auto', 6))).toEqual([3, 3])
  })

  it('gives the first terminal most of the space in One large', () => {
    const [first, ...rest] = zoneRects(of('main', 4))
    expect(first).toEqual({ x: 0, y: 0, w: 0.6, h: 1 })
    for (const r of rest) expect(r.h).toBeCloseTo(1 / 3)
  })
})

describe('own layouts', () => {
  // One on the left, two on top of each other on the right.
  const root: LayoutNode = { dir: 'row', sizes: [0.7, 0.3], items: ['zone', { dir: 'column', sizes: [0.25, 0.75], items: ['zone', 'zone'] }] }
  const state: LayoutState = { tabs: { t: { layout: 'mine', count: null }, x: { layout: 'gone', count: 2 } }, custom: [{ id: 'mine', name: 'Mine', root }] }

  it('set the number of terminals per page, and fill the page with fewer', () => {
    expect(pageSizeOf(state, choiceOf(state, 't'), 6)).toBe(3)
    expect(keepFirst(root, 1)).toBe('zone')
    expect(keepFirst(root, 2)).toEqual({ dir: 'row', sizes: [0.7, 0.3], items: ['zone', 'zone'] })
    for (const n of [1, 2, 3]) expectFull(arrange(state, choiceOf(state, 't'), n, WIDE, 15))
  })

  it('that are gone, and tabs without a choice, are automatic', () => {
    expect(choiceOf(state, 'x')).toEqual(DEFAULT_CHOICE)
    expect(choiceOf(state, 'constructor')).toEqual(DEFAULT_CHOICE)
    expect(pageSizeOf(state, DEFAULT_CHOICE, 6)).toBe(6)
    expect(pageSizeOf(state, { layout: 'rows', count: null }, 12)).toBe(MAX_STRIPS)
  })

  it('can be split and have zones removed', () => {
    expect(splitZone('zone', 0, 'row')).toEqual({ dir: 'row', sizes: [0.5, 0.5], items: ['zone', 'zone'] })
    // Splitting along the way it already goes adds a neighbor, not a level.
    expect(splitZone(root, 0, 'row')).toMatchObject({ dir: 'row', sizes: [0.35, 0.35, 0.3] })
    expect(removeZone(root, 0)).toEqual({ dir: 'column', sizes: [0.25, 0.75], items: ['zone', 'zone'] })
    expect(removeZone('zone', 0)).toBe('zone')
    expectFull(splitZone(splitZone(root, 2, 'row'), 1, 'column'))
  })

  it('are resized by their dividers, which stop before a zone gets too small', () => {
    const [inner, outer] = [dividers(root).find((d) => d.dir === 'column')!, dividers(root).find((d) => d.dir === 'row')!]
    expect(inner).toMatchObject({ path: [1], index: 0, at: { x: 0.7, y: 0.25, h: 0 } })
    expect(zoneRects(moveDivider(root, inner, 0.25)).map((r) => r.h)).toEqual([1, 0.5, 0.5])
    expect(zoneRects(moveDivider(root, outer, 0.9))[0].w).toBeCloseTo(0.9)
    expect(zoneRects(moveDivider(root, outer, -0.9))[0].w).toBeCloseTo(0.1)
  })

  it('are checked when read', () => {
    expect(normalizeNode(root)).toEqual(root)
    expect(normalizeNode({ dir: 'row', sizes: [2, 2], items: ['zone', 'zone'], extra: 1 })).toEqual({ dir: 'row', sizes: [0.5, 0.5], items: ['zone', 'zone'] })
    for (const bad of [null, 'x', {}, { dir: 'row', sizes: [1], items: ['zone'] }, { dir: 'row', sizes: [1, -1], items: ['zone', 'zone'] }, { dir: 'up', sizes: [1, 1], items: ['zone', 'zone'] }]) {
      expect(normalizeNode(bad)).toBeNull()
    }
    expect(normalizeNode({ dir: 'row', sizes: Array(37).fill(1), items: Array(37).fill('zone') })).toBeNull()
    let deep: unknown = 'zone'
    for (let i = 0; i < 5000; i++) deep = { dir: i % 2 ? 'row' : 'column', sizes: [1, 1], items: ['zone', deep] }
    expect(normalizeNode(deep)).toBeNull()
  })

  describe('LayoutStore', () => {
    let dir: string
    let path: string
    beforeEach(() => {
      dir = mkdtempSync(join(tmpdir(), 'bulkssh-layouts-'))
      path = join(dir, 'layouts.json')
    })
    afterEach(() => rmSync(dir, { recursive: true, force: true }))

    it('remembers what each tab uses', () => {
      const store = new LayoutStore(path)
      expect(store.state()).toEqual(NO_LAYOUTS)
      store.choose(['a', 'b'], { layout: 'columns', count: 3 })
      store.choose(['b'], DEFAULT_CHOICE)
      expect(new LayoutStore(path).state().tabs).toEqual({ a: { layout: 'columns', count: 3 } })
      store.forgetTab('a')
      expect(new LayoutStore(path).state().tabs).toEqual({})
      expect(() => store.choose(['a'], { layout: 'nope' })).toThrow('Layout not found')
    })

    it('saves layouts, uses them at once, and lets go of deleted ones', () => {
      const store = new LayoutStore(path)
      store.save(' Mine ', root, 'a')
      store.save('mine', root, 'b')
      const [first, second] = store.state().custom
      expect([first.name, second.name]).toEqual(['Mine', 'mine 2'])
      store.save('Mine', 'zone', 'a', first.id)
      expect(new LayoutStore(path).state()).toEqual(store.state())
      expect(store.state().custom[0]).toEqual({ id: first.id, name: 'Mine', root: 'zone' })
      store.delete(first.id)
      expect(store.state().tabs).toEqual({ b: { layout: second.id, count: null } })
      store.save('Loose', root, null)
      expect(store.state().tabs).toEqual({ b: { layout: second.id, count: null } })
      expect(() => store.save('', root, 'a')).toThrow('Give the layout a name')
      expect(() => store.save('x', { dir: 'row' }, 'a')).toThrow('Invalid layout')
    })

    it('survives a damaged file', () => {
      writeFileSync(path, JSON.stringify({ custom: [null, { id: 'auto', root }, { id: 'k', root, name: 3 }, { id: 'j', root: 7 }], tabs: { a: { layout: 'k', count: 900 }, b: { layout: 'j' }, c: 4 } }))
      expect(new LayoutStore(path).state()).toEqual({ custom: [{ id: 'k', name: 'Layout', root }], tabs: { a: { layout: 'k', count: null } } })
      for (const text of ['null', '[]', '"x"']) {
        writeFileSync(path, text)
        expect(new LayoutStore(path).state()).toEqual(NO_LAYOUTS)
      }
    })
  })
})

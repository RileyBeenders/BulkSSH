import { cleanName } from './names'
import { MAX_PAGE_SIZE } from './settings'

// How the terminals of one page share the screen. A layout is a tree: a zone
// holds one terminal, a split divides its space between its items. Whatever the
// tree, its zones always fill the whole space.

export interface Split {
  // row: side by side. column: on top of each other.
  dir: 'row' | 'column'
  // The share of each item; they add up to 1.
  sizes: number[]
  items: LayoutNode[]
}
export type LayoutNode = 'zone' | Split

export interface Box {
  width: number
  height: number
}

// Shares of the whole, from 0 to 1.
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export const TEMPLATES = ['auto', 'columns', 'rows', 'grid', 'main'] as const
export type Template = (typeof TEMPLATES)[number]

export interface CustomLayout {
  id: string
  name: string
  root: LayoutNode
}

// What a tab uses: a template, or one of the user's layouts.
export interface LayoutChoice {
  layout: string
  // Terminals per page; null follows the profile, or else Settings. One of the
  // user's own layouts has as many as it has zones.
  count: number | null
}

export interface LayoutState {
  // Tab id -> choice, for tabs that don't use DEFAULT_CHOICE.
  tabs: Record<string, LayoutChoice>
  custom: CustomLayout[]
}

export const DEFAULT_CHOICE: LayoutChoice = { layout: 'auto', count: null }
export const NO_LAYOUTS: LayoutState = { tabs: {}, custom: [] }
export const MAX_LAYOUTS = 50
export const MAX_LAYOUT_NAME = 40
// More strips than this would be too thin to use.
export const MAX_STRIPS = 8
// The smallest share of a split an item can have.
export const MIN_SHARE = 0.1
const MAX_DEPTH = 12

export const isTemplate = (id: string): id is Template => (TEMPLATES as readonly string[]).includes(id)

export const maxCount = (layout: string): number =>
  layout === 'columns' || layout === 'rows' ? MAX_STRIPS : MAX_PAGE_SIZE

export const choiceOf = (state: LayoutState, tabId: string): LayoutChoice => {
  const choice = Object.hasOwn(state.tabs, tabId) ? state.tabs[tabId] : DEFAULT_CHOICE
  return isTemplate(choice.layout) || state.custom.some((c) => c.id === choice.layout) ? choice : DEFAULT_CHOICE
}

// Terminals per page. `usual` is the profile's number, or the one in Settings.
export function pageSizeOf(state: LayoutState, choice: LayoutChoice, usual: number): number {
  const own = state.custom.find((c) => c.id === choice.layout)
  return own ? zoneCount(own.root) : Math.min(choice.count ?? usual, maxCount(choice.layout))
}

// The layout for a page with `count` terminals. `box` is the space for them and
// `fontSize` that of their text; only the automatic one looks at those.
export function arrange(state: LayoutState, choice: LayoutChoice, count: number, box: Box, fontSize: number): LayoutNode {
  const n = Math.max(1, count)
  const own = state.custom.find((c) => c.id === choice.layout)
  if (own) return keepFirst(own.root, n)
  switch (choice.layout) {
    case 'columns':
      return strips('row', n)
    case 'rows':
      return strips('column', n)
    case 'grid':
      return lines(n, Math.ceil(n / Math.ceil(Math.sqrt(n))))
    case 'main':
      return mainAndRest(n)
    default:
      return balanced(n, box, fontSize)
  }
}

const split = (dir: Split['dir'], items: LayoutNode[], sizes = items.map(() => 1 / items.length)): LayoutNode =>
  items.length === 1 ? items[0] : { dir, sizes, items }

const strips = (dir: Split['dir'], n: number): LayoutNode => split(dir, Array<LayoutNode>(n).fill('zone'))

// `rows` rows, each as wide as the page. When they can't all hold the same
// number, the last ones hold one less, and those terminals are wider.
function lines(n: number, rows: number): LayoutNode {
  const [each, extra] = [Math.floor(n / rows), n % rows]
  return split(
    'column',
    Array.from({ length: rows }, (_, i) => strips('row', each + (i < extra ? 1 : 0)))
  )
}

// One large terminal on the left, the others on top of each other next to it,
// in two columns once there are many.
function mainAndRest(n: number): LayoutNode {
  if (n === 1) return 'zone'
  const rest = n - 1
  return split('row', ['zone', rest <= 4 ? strips('column', rest) : lines(rest, Math.ceil(rest / 2))], [0.6, 0.4])
}

// Rows and columns that bring every terminal closest to a full 80×24. Equal
// tiles win unless they would be much smaller than uneven ones, and two or
// three terminals are always equal strips.
function balanced(n: number, box: Box, fontSize: number): LayoutNode {
  const [fullWidth, fullHeight] = [80 * 0.6 * fontSize, 24 * 1.2 * fontSize + 40]
  const options = Array.from({ length: n }, (_, i) => i + 1).map((rows) => ({
    rows,
    equal: n % rows === 0,
    score: Math.min(1, box.width / Math.ceil(n / rows) / fullWidth, box.height / rows / fullHeight)
  }))
  const best = (list: typeof options): (typeof options)[number] => list.reduce((a, b) => (b.score > a.score ? b : a))
  const [any, equal] = [best(options), best(options.filter((o) => o.equal))]
  return lines(n, (n <= 3 || equal.score >= 0.75 * any.score ? equal : any).rows)
}

export const zoneCount = (node: LayoutNode): number =>
  node === 'zone' ? 1 : node.items.reduce((sum, item) => sum + zoneCount(item), 0)

// Where each zone is, in the order terminals fill them.
export function zoneRects(node: LayoutNode, at: Rect = { x: 0, y: 0, w: 1, h: 1 }): Rect[] {
  return node === 'zone' ? [at] : node.items.flatMap((item, i) => zoneRects(item, itemRect(node, i, at)))
}

function itemRect({ dir, sizes }: Split, index: number, { x, y, w, h }: Rect): Rect {
  const before = sum(sizes.slice(0, index))
  return dir === 'row'
    ? { x: x + before * w, y, w: sizes[index] * w, h }
    : { x, y: y + before * h, w, h: sizes[index] * h }
}

// The layout for fewer terminals than it has zones: the empty ones go, and
// their neighbors take the space.
export function keepFirst(node: LayoutNode, n: number): LayoutNode {
  let left = Math.max(1, n)
  return filterZones(node, () => left-- > 0) ?? 'zone'
}

function filterZones(node: LayoutNode, keep: () => boolean): LayoutNode | null {
  if (node === 'zone') return keep() ? node : null
  const kept = node.items
    .map((item, i) => ({ item: filterZones(item, keep), size: node.sizes[i] }))
    .filter((k): k is { item: LayoutNode; size: number } => k.item !== null)
  return kept.length === 0 ? null : tidy({ dir: node.dir, items: kept.map((k) => k.item), sizes: kept.map((k) => k.size) })
}

// Shares add up to 1, and a split inside one of the same direction joins it.
function tidy(node: Split): LayoutNode {
  const total = sum(node.sizes)
  const parts = node.items.flatMap((item, i) => {
    const size = node.sizes[i] / total
    return item !== 'zone' && item.dir === node.dir
      ? item.items.map((inner, k) => ({ item: inner, size: size * item.sizes[k] }))
      : [{ item, size }]
  })
  return split(node.dir, parts.map((p) => p.item), parts.map((p) => p.size))
}

// Editing. Zones are named by their index in zoneRects, splits by the path of
// item indexes that leads to them.

export function splitZone(root: LayoutNode, zone: number, dir: Split['dir']): LayoutNode {
  let index = 0
  const visit = (node: LayoutNode): LayoutNode => {
    if (node === 'zone') return index++ === zone ? strips(dir, 2) : node
    return tidy({ ...node, items: node.items.map(visit) })
  }
  return visit(root)
}

export function removeZone(root: LayoutNode, zone: number): LayoutNode {
  let index = 0
  return filterZones(root, () => index++ !== zone) ?? 'zone'
}

export interface Divider {
  path: number[]
  // Between this item and the next.
  index: number
  dir: Split['dir']
  // The line itself (no width in the direction it moves), and the space of the
  // split it belongs to.
  at: Rect
  within: Rect
}

export function dividers(node: LayoutNode, at: Rect = { x: 0, y: 0, w: 1, h: 1 }, path: number[] = []): Divider[] {
  if (node === 'zone') return []
  return node.items.flatMap((item, index) => {
    const r = itemRect(node, index, at)
    const inner = dividers(item, r, [...path, index])
    if (index === node.items.length - 1) return inner
    const line = node.dir === 'row' ? { x: r.x + r.w, y: r.y, w: 0, h: r.h } : { x: r.x, y: r.y + r.h, w: r.w, h: 0 }
    return [...inner, { path, index, dir: node.dir, at: line, within: at }]
  })
}

// Moves a divider by a share of its split. Only its two neighbors change, and
// neither gets smaller than MIN_SHARE (or than it was, if it was smaller).
export function moveDivider(root: LayoutNode, { path, index }: Pick<Divider, 'path' | 'index'>, by: number): LayoutNode {
  if (root === 'zone') return root
  if (path.length > 0) {
    const [next, ...rest] = path
    return { ...root, items: root.items.map((item, i) => (i === next ? moveDivider(item, { path: rest, index }, by) : item)) }
  }
  const [a, b] = [root.sizes[index], root.sizes[index + 1]]
  if (a === undefined || b === undefined) return root
  const move = Math.max(Math.min(0, MIN_SHARE - a), Math.min(Math.max(0, b - MIN_SHARE), by))
  return { ...root, sizes: root.sizes.map((s, i) => (i === index ? a + move : i === index + 1 ? b - move : s)) }
}

// Reading saved or received layouts, copying only known fields.

export function normalizeNode(input: unknown): LayoutNode | null {
  const node = readNode(input, 0)
  return node && zoneCount(node) <= MAX_PAGE_SIZE ? node : null
}

function readNode(input: unknown, depth: number): LayoutNode | null {
  if (input === 'zone') return 'zone'
  if (typeof input !== 'object' || input === null || depth > MAX_DEPTH) return null
  const { dir, sizes, items } = input as Record<string, unknown>
  if (dir !== 'row' && dir !== 'column') return null
  if (!Array.isArray(items) || !Array.isArray(sizes)) return null
  if (items.length < 2 || items.length > MAX_PAGE_SIZE || sizes.length !== items.length) return null
  if (!sizes.every((s) => typeof s === 'number' && Number.isFinite(s) && s > 0)) return null
  const nodes = items.map((item) => readNode(item, depth + 1))
  return nodes.includes(null) ? null : tidy({ dir, sizes, items: nodes as LayoutNode[] })
}

export function normalizeChoice(input: unknown): LayoutChoice | null {
  if (typeof input !== 'object' || input === null) return null
  const { layout, count } = input as Record<string, unknown>
  if (typeof layout !== 'string' || layout === '') return null
  const valid = Number.isInteger(count) && (count as number) >= 1 && (count as number) <= maxCount(layout)
  return { layout, count: valid ? (count as number) : null }
}

export const layoutName = (v: unknown): string => cleanName(v, MAX_LAYOUT_NAME)

const sum = (list: readonly number[]): number => list.reduce((a, b) => a + b, 0)

import { useState } from 'react'
import {
  arrange,
  choiceOf,
  isTemplate,
  maxCount,
  pageSizeOf,
  TEMPLATES,
  zoneRects,
  type CustomLayout,
  type LayoutChoice,
  type LayoutNode,
  type LayoutState,
  type Template
} from '@shared/layout'
import type { Tab } from '@shared/tabs'
import { bridge, errorMessage } from '../bridge'
import { Icon } from './Icon'
import { LayoutEditor } from './LayoutEditor'
import { Modal } from './Modal'
import { placed } from './Stage'

interface Props {
  state: LayoutState
  // The tab whose layout is being chosen.
  tab: Tab
  allTabs: string[]
  // Terminals per page from the profile or Settings.
  usualCount: number
  onChange: (state: LayoutState) => void
  // Changes what tabs use, for a theme that keeps its own choices. They are
  // saved when this is missing.
  onChoose?: (tabs: string[], choice: LayoutChoice) => void
  onClose: () => void
}

const NAMES: Record<Template, [name: string, about: string]> = {
  auto: ['Automatic', 'Whatever gives each terminal the most room'],
  columns: ['Columns', 'Side by side'],
  rows: ['Rows', 'On top of each other'],
  grid: ['Grid', 'As square as it gets'],
  main: ['One large', 'The first is large, the others next to it']
}

// Pictures are drawn as if on an ordinary wide screen.
const SCREEN = { width: 1400, height: 800 }

// Picks how terminals share the screen in one tab. Every choice applies at
// once, with the app next to the panel as the preview.
export function LayoutDialog({ state, tab, allTabs, usualCount, onChange, onChoose, onClose }: Props): React.JSX.Element {
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [editing, setEditing] = useState<{ layout: CustomLayout | null; root: LayoutNode } | null>(null)
  const choice = choiceOf(state, tab.id)
  const count = pageSizeOf(state, choice, usualCount)
  const own = state.custom.find((c) => c.id === choice.layout) ?? null
  const picture = (layout: string, n = count): LayoutNode =>
    arrange(state, { layout, count: null }, Math.min(n, maxCount(layout)), SCREEN, 13)

  const run = async (action: () => Promise<LayoutState | undefined>, done = ''): Promise<void> => {
    setError('')
    setNotice('')
    setConfirmDelete(false)
    try {
      const next = await action()
      if (next) onChange(next)
      setNotice(done)
    } catch (err) {
      setError(errorMessage(err))
    }
  }
  const chooseFor = async (tabs: string[], next: LayoutChoice): Promise<LayoutState | undefined> =>
    onChoose ? void onChoose(tabs, next) : bridge?.layouts.choose(tabs, next)
  const choose = (next: LayoutChoice): Promise<void> => run(() => chooseFor([tab.id], next))
  const pick = (layout: string): Promise<void> => {
    // The number stays, except that many thin strips are rarely what is meant.
    const strips = (layout === 'columns' || layout === 'rows') && count > 4
    return choose({ layout, count: !isTemplate(layout) ? null : strips ? 4 : choice.count })
  }

  if (editing) {
    return (
      <LayoutEditor
        name={editing.layout?.name ?? ''}
        root={editing.root}
        onSave={async (name, root) => {
          const next = await bridge?.layouts.save(name, root, onChoose ? null : tab.id, editing.layout?.id)
          if (next) {
            onChange(next)
            onChoose?.([tab.id], { layout: editing.layout?.id ?? next.custom[next.custom.length - 1].id, count: null })
          }
          setEditing(null)
        }}
        onClose={() => setEditing(null)}
      />
    )
  }

  const card = (id: string, name: string, about: string, root: LayoutNode): React.JSX.Element => (
    <label key={id} className={`profile-card${id === choice.layout ? ' current' : ''}`} title={about}>
      <input type="radio" name="layout" checked={id === choice.layout} onChange={() => void pick(id)} />
      <LayoutPicture root={root} />
      <span className="name">{name}</span>
    </label>
  )

  return (
    <Modal title="Layout" onClose={onClose} side>
      <div className="form">
        <p className="muted">
          How terminals share the screen in “{tab.name}”. They always fill all of it, also when a page has fewer.
        </p>

        <fieldset>
          <legend>Terminals per page</legend>
          {own ? (
            <p className="muted">
              “{own.name}” has room for {count}. Edit it to change that.
            </p>
          ) : (
            <div className="stepper">
              <button type="button" onClick={() => void choose({ ...choice, count: count - 1 })} disabled={count <= 1} aria-label="Fewer">
                <Icon name="minus" />
              </button>
              <output aria-live="polite">{count}</output>
              <button
                type="button"
                onClick={() => void choose({ ...choice, count: count + 1 })}
                disabled={count >= maxCount(choice.layout)}
                aria-label="More"
              >
                <Icon name="plus" />
              </button>
              {choice.count !== null && (
                <button type="button" className="link" onClick={() => void choose({ ...choice, count: null })}>
                  Use the usual {Math.min(usualCount, maxCount(choice.layout))}
                </button>
              )}
            </div>
          )}
        </fieldset>

        <fieldset>
          <legend>Arrangement</legend>
          <div className="profile-list layouts" role="radiogroup" aria-label="Arrangement">
            {TEMPLATES.map((id) => card(id, ...NAMES[id], picture(id)))}
          </div>
        </fieldset>

        <fieldset>
          <legend>Your layouts</legend>
          {state.custom.length === 0 ? (
            <p className="muted">Draw your own: split the screen into zones of any size.</p>
          ) : (
            <div className="profile-list layouts" role="radiogroup" aria-label="Your layouts">
              {state.custom.map((c) => card(c.id, c.name, c.name, c.root))}
            </div>
          )}
          <div className="row wrap">
            <button type="button" onClick={() => setEditing({ layout: null, root: picture(choice.layout) })} disabled={!bridge}>
              <Icon name="plus" /> New layout
            </button>
            {own && (
              <>
                <button type="button" onClick={() => setEditing({ layout: own, root: own.root })}>
                  Edit
                </button>
                {confirmDelete ? (
                  <button type="button" className="danger-button" onClick={() => void run(async () => bridge?.layouts.remove(own.id))}>
                    Delete “{own.name}”
                  </button>
                ) : (
                  <button type="button" onClick={() => setConfirmDelete(true)}>
                    Delete
                  </button>
                )}
              </>
            )}
          </div>
        </fieldset>

        {error && <p className="errors">{error}</p>}
        <p className="muted" role="status">
          {notice || 'To move between pages, scroll with Shift held, or drag the bar below the terminals.'}
        </p>
        <div className="actions sticky">
          {allTabs.length > 1 && (
            <button type="button" onClick={() => void run(() => chooseFor(allTabs, choice), 'Every tab uses this layout now.')}>
              Use in every tab
            </button>
          )}
          <button type="button" className="primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </Modal>
  )
}

function LayoutPicture({ root }: { root: LayoutNode }): React.JSX.Element {
  return (
    <span className="layout-picture" aria-hidden="true">
      {zoneRects(root).map((r, i) => (
        <span key={i} style={placed(r)} />
      ))}
    </span>
  )
}

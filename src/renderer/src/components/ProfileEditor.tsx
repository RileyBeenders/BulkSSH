import { useEffect, useState, type FormEvent } from 'react'
import {
  SIDEBAR_WIDTH,
  TERMINAL_FONT_SIZE,
  type Palette,
  type ProfileState,
  type SavedProfile,
  type Style,
  type UiProfile
} from '@shared/profile'
import { MAX_PAGE_SIZE } from '@shared/settings'
import { BUILT_IN_SCHEMES } from '@shared/terminalSchemes'
import { bridge, errorMessage } from '../bridge'
import { Modal } from './Modal'

interface Props {
  profile: SavedProfile
  // Devices per page from Settings, used when the profile has none.
  settingsPageSize: number
  // Shows the draft in the app behind the panel; null goes back to the saved one.
  onPreview: (draft: UiProfile | null) => void
  onSaved: (state: ProfileState) => void
  onClose: () => void
}

const COLORS: Array<[keyof Palette, string]> = [
  ['accent', 'Accent'],
  ['action', 'Buttons'],
  ['background', 'Page'],
  ['surface', 'Tiles'],
  ['text', 'Text']
]

const STYLES: Record<Style, string> = { calm: 'Calm', technical: 'Technical', retro: 'Retro' }
const STYLE_FONTS: Record<Style, string> = { calm: 'Hanken Grotesk', technical: 'Inter', retro: 'Consolas' }

// Edits a profile in a side panel, with the app next to it as the preview.
export function ProfileEditor({ profile, settingsPageSize, onPreview, onSaved, onClose }: Props): React.JSX.Element {
  const [draft, setDraft] = useState<UiProfile>(() =>
    profile.builtIn ? { ...profile, name: `My ${profile.name}` } : profile
  )
  const [error, setError] = useState('')
  const { terminal, layout, interaction } = draft

  useEffect(() => onPreview(draft), [draft])

  const cancel = (): void => {
    onPreview(null)
    onClose()
  }
  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (draft.name.trim() === '') return setError('Give the profile a name')
    try {
      if (bridge) onSaved(await bridge.profiles.save(draft, profile.builtIn ? undefined : profile.id))
      onClose()
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const set = (change: Partial<UiProfile>): void => setDraft((d) => ({ ...d, ...change }))
  const setTerminal = (change: Partial<UiProfile['terminal']>): void => set({ terminal: { ...terminal, ...change } })
  const setLayout = (change: Partial<UiProfile['layout']>): void => set({ layout: { ...layout, ...change } })
  const setInteraction = (change: Partial<UiProfile['interaction']>): void =>
    set({ interaction: { ...interaction, ...change } })

  const scheme =
    terminal.colors === null
      ? ''
      : (Object.entries(BUILT_IN_SCHEMES).find(([, s]) => JSON.stringify(s) === JSON.stringify(terminal.colors))?.[0] ??
        'custom')

  return (
    <Modal title={profile.builtIn ? `Customize ${profile.name}` : 'Edit profile'} onClose={cancel} side>
      <form className="form" onSubmit={(e) => void submit(e)}>
        {profile.builtIn && <p className="muted">Saved as a new profile; {profile.name} stays as it is.</p>}
        <label>
          Name
          <input value={draft.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} autoFocus />
        </label>

        <fieldset>
          <legend>Colors and shape</legend>
          <div className="pair">
            <Choice label="Style" value={draft.style} options={STYLES} onChange={(style) => set({ style })} />
            <Choice
              label="Mode"
              value={draft.appearance}
              options={{ system: 'Follow Windows', light: 'Light', dark: 'Dark' }}
              onChange={(appearance) => set({ appearance })}
            />
            <Choice
              label="Corners"
              value={draft.corners}
              options={{ round: 'Round', soft: 'Soft', square: 'Square' }}
              onChange={(corners) => set({ corners })}
            />
          </div>
          {(['light', 'dark'] as const).map((mode) => (
            <div key={mode} className="palette" role="group" aria-label={`${mode === 'light' ? 'Light' : 'Dark'} colors`}>
              <span className="muted">{mode === 'light' ? 'Light' : 'Dark'}</span>
              {COLORS.map(([key, label]) => (
                <label key={key} className="color">
                  <input
                    type="color"
                    value={draft[mode][key]}
                    onChange={(e) => set({ [mode]: { ...draft[mode], [key]: e.target.value } })}
                  />
                  {label}
                </label>
              ))}
            </div>
          ))}
          <label>
            App font
            <input
              value={draft.font}
              onChange={(e) => set({ font: e.target.value })}
              placeholder={`${STYLE_FONTS[draft.style]} (from the style)`}
              spellCheck={false}
            />
          </label>
        </fieldset>

        <fieldset>
          <legend>Terminals</legend>
          <label>
            Colors
            <select
              value={scheme}
              onChange={(e) =>
                setTerminal({ colors: e.target.value === '' ? null : (BUILT_IN_SCHEMES[e.target.value] ?? terminal.colors) })
              }
            >
              <option value="">Same as Command Prompt on this PC</option>
              {scheme === 'custom' && <option value="custom">From the imported profile</option>}
              {Object.keys(BUILT_IN_SCHEMES).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Font
            <input
              value={terminal.font ?? ''}
              onChange={(e) => setTerminal({ font: e.target.value || null })}
              placeholder="Same as Command Prompt"
              spellCheck={false}
            />
          </label>
          <div className="pair">
            <Range
              label="Text size"
              unit="px"
              {...TERMINAL_FONT_SIZE}
              value={terminal.fontSize}
              onChange={(fontSize) => setTerminal({ fontSize })}
            />
            <Choice
              label="Cursor"
              value={terminal.cursor ?? 'system'}
              options={{ system: 'Same as Command Prompt', bar: 'Bar', block: 'Block', underline: 'Underline' }}
              onChange={(cursor) => setTerminal({ cursor: cursor === 'system' ? null : cursor })}
            />
          </div>
          <Toggle label="Blinking cursor" checked={terminal.cursorBlink} onChange={(cursorBlink) => setTerminal({ cursorBlink })} />
        </fieldset>

        <fieldset>
          <legend>Layout</legend>
          <div className="pair">
            <Choice
              label="Device list"
              value={layout.sidebar}
              options={{ left: 'Left', right: 'Right', hidden: 'Hidden' }}
              onChange={(sidebar) => setLayout({ sidebar })}
            />
            <Choice
              label="Spacing"
              value={layout.density}
              options={{ spacious: 'Spacious', roomy: 'Normal', compact: 'Compact' }}
              onChange={(density) => setLayout({ density })}
            />
            <label>
              Devices per page
              <input
                type="number"
                min={1}
                max={MAX_PAGE_SIZE}
                value={layout.pageSize ?? ''}
                onChange={(e) => setLayout({ pageSize: clampOrNull(e.target.value) })}
                placeholder={`${settingsPageSize} (from Settings)`}
              />
            </label>
          </div>
          <Range
            label="List width"
            unit="px"
            step={10}
            {...SIDEBAR_WIDTH}
            value={layout.sidebarWidth}
            onChange={(sidebarWidth) => setLayout({ sidebarWidth })}
          />
          {layout.sidebar === 'hidden' && <p className="muted">The button at the top left shows the list when you need it.</p>}
        </fieldset>

        <fieldset>
          <legend>Mouse in terminals</legend>
          <Toggle
            label="Copy text as soon as it is selected"
            checked={interaction.copyOnSelect}
            onChange={(copyOnSelect) => setInteraction({ copyOnSelect })}
          />
          <Toggle
            label="Right-click copies the selection, or pastes"
            checked={interaction.rightClick === 'copy-paste'}
            onChange={(on) => setInteraction({ rightClick: on ? 'copy-paste' : 'nothing' })}
          />
        </fieldset>

        {error && <p className="errors">{error}</p>}
        <div className="actions sticky">
          <button type="button" onClick={cancel}>
            Cancel
          </button>
          <button type="submit" className="primary">
            Save
          </button>
        </div>
      </form>
    </Modal>
  )
}

function clampOrNull(text: string): number | null {
  const n = Math.round(Number(text))
  return text === '' || !Number.isFinite(n) ? null : Math.min(MAX_PAGE_SIZE, Math.max(1, n))
}

function Choice<T extends string>(props: {
  label: string
  value: T
  options: Record<T, string>
  onChange: (value: T) => void
}): React.JSX.Element {
  return (
    <label>
      {props.label}
      <select value={props.value} onChange={(e) => props.onChange(e.target.value as T)}>
        {Object.entries<string>(props.options).map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

function Range(props: {
  label: string
  unit: string
  min: number
  max: number
  step?: number
  value: number
  onChange: (value: number) => void
}): React.JSX.Element {
  return (
    <label>
      <span>
        {props.label} <span className="num">{`${props.value} ${props.unit}`}</span>
      </span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  )
}

function Toggle(props: { label: string; checked: boolean; onChange: (on: boolean) => void }): React.JSX.Element {
  return (
    <label className="inline">
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      {props.label}
    </label>
  )
}

// Light, rounded line icons on a 16×16 grid, drawn in the text color.
const circle = (x: number, y: number, r: number): string =>
  `M${x + r} ${y}a${r} ${r} 0 1 1-${2 * r} 0 ${r} ${r} 0 0 1 ${2 * r} 0z`

const PATHS = {
  play: 'M5.2 3.4v9.2L12.4 8z',
  stop: 'M4.7 4.7h6.6v6.6H4.7z',
  edit: 'M13 8.8v2.9a1.8 1.8 0 0 1-1.8 1.8H4.3a1.8 1.8 0 0 1-1.8-1.8V4.8A1.8 1.8 0 0 1 4.3 3h2.9M6.6 9.4l.4-1.9 5-5a1.06 1.06 0 0 1 1.5 1.5l-5 5z',
  close: 'M3.6 3.6l8.8 8.8M12.4 3.6l-8.8 8.8',
  trash:
    'M2.8 4.3h10.4M6 4.1V3.2a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v.9M4 4.3l.5 8a1.4 1.4 0 0 0 1.4 1.3h4.2a1.4 1.4 0 0 0 1.4-1.3l.5-8M6.7 6.9v4.2M9.3 6.9v4.2',
  download: 'M8 2.6v7.2M5.1 7 8 9.9 10.9 7M2.9 10.7v1.1a1.6 1.6 0 0 0 1.6 1.6h7a1.6 1.6 0 0 0 1.6-1.6v-1.1',
  expand: 'M9.6 2.8h3.6v3.6M13 3 9.2 6.8M6.4 13.2H2.8V9.6M3 13l3.8-3.8',
  collapse: 'M12.8 6.8H9.2V3.2M9.4 6.6l3.8-3.8M3.2 9.2h3.6v3.6M6.6 9.4l-3.8 3.8',
  left: 'M9.8 3.2 5 8l4.8 4.8',
  right: 'M6.2 3.2 11 8l-4.8 4.8',
  plus: 'M8 3v10M3 8h10',
  sidebar: 'M2 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM6.2 3v10M3.6 5.4h1M3.6 7.2h1',
  sliders: `M2 4h6.8M12.4 4H14M2 8h1.6M7.2 8H14M2 12h5.8M11.4 12H14${circle(10.6, 4, 1.8)}${circle(5.4, 8, 1.8)}${circle(9.6, 12, 1.8)}`,
  key: 'M7.2 8.8 13 3M11 5l1.8 1.8M9.3 6.7l1.4 1.4M7.6 11a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0z',
  prompt: 'M3.4 4.2 7.2 8l-3.8 3.8M8.6 11.8h4.2',
  terminal: 'M1.8 5a2 2 0 0 1 2-2h8.4a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H3.8a2 2 0 0 1-2-2zM4.6 6.2 6.6 8l-2 1.8M8 10h2.8',
  mirror:
    'M5.2 5.2V4a1.6 1.6 0 0 1 1.6-1.6h5.2A1.6 1.6 0 0 1 13.6 4v5.2a1.6 1.6 0 0 1-1.6 1.6h-1.2M4 5.2h5.2a1.6 1.6 0 0 1 1.6 1.6V12a1.6 1.6 0 0 1-1.6 1.6H4A1.6 1.6 0 0 1 2.4 12V6.8A1.6 1.6 0 0 1 4 5.2z',
  layout: 'M2 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM9 3v10M9 8h5',
  sideBySide: 'M2 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM8 3v10',
  stacked: 'M2 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 8h12',
  minus: 'M3 8h10',
  info: `M8 7.4v3.7M8 5v.1${circle(8, 8, 6.2)}`,
  sun: `M8 1.6v1.2M8 13.2v1.2M1.6 8h1.2M13.2 8h1.2M3.5 3.5l.8.8M11.7 11.7l.8.8M3.5 12.5l.8-.8M11.7 4.3l.8-.8${circle(8, 8, 2.7)}`,
  moon: 'M13.4 9.6A5.7 5.7 0 0 1 6.4 2.6a5.7 5.7 0 1 0 7 7z',
  settings:
    'M6.73 3.42L6.93 1.79L9.07 1.79L9.27 3.42L10.34 3.87L11.64 2.86L13.14 4.36L12.13 5.66L12.58 6.73L14.21 6.93L14.21 9.07L12.58 9.27L12.13 10.34L13.14 11.64L11.64 13.14L10.34 12.13L9.27 12.58L9.07 14.21L6.93 14.21L6.73 12.58L5.66 12.13L4.36 13.14L2.86 11.64L3.87 10.34L3.42 9.27L1.79 9.07L1.79 6.93L3.42 6.73L3.87 5.66L2.86 4.36L4.36 2.86L5.66 3.87zM10.1 8a2.1 2.1 0 1 1-4.2 0 2.1 2.1 0 0 1 4.2 0z'
} as const

export type IconName = keyof typeof PATHS

const FILLED: ReadonlySet<IconName> = new Set(['play', 'stop'])

export function Icon({ name }: { name: IconName }): React.JSX.Element {
  const filled = FILLED.has(name)
  return (
    <svg
      className="icon"
      viewBox="0 0 16 16"
      width="16"
      height="16"
      aria-hidden="true"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={filled ? 1.4 : 1.25}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}

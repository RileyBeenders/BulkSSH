import type { TerminalColors } from './terminalTheme'

// Windows Terminal's built-in color schemes. Its settings file only names the
// scheme in use, so the colors have to come from here.
export const BUILT_IN_SCHEMES: Record<string, TerminalColors> = {
  'Dimidium': {
    foreground: '#bab7b6',
    background: '#141414',
    cursor: '#37e57b',
    ansi: [
      '#000000', '#cf494c', '#60b442', '#db9c11', '#0575d8', '#af5ed2', '#1db6bb', '#bab7b6',
      '#817e7e', '#ff643b', '#37e57b', '#fccd1a', '#688dfd', '#ed6fe9', '#32e0fb', '#dee3e4'
    ]
  },
  'Ottosson': {
    foreground: '#bebebe',
    background: '#000000',
    cursor: '#ffffff',
    ansi: [
      '#000000', '#be2c21', '#3fae3a', '#be9a4a', '#204dbe', '#bb54be', '#00a7b2', '#bebebe',
      '#808080', '#ff3e30', '#58ea51', '#ffc944', '#2f6aff', '#fc74ff', '#00e1f0', '#ffffff'
    ]
  },
  'Campbell': {
    foreground: '#cccccc',
    background: '#0c0c0c',
    cursor: '#ffffff',
    ansi: [
      '#0c0c0c', '#c50f1f', '#13a10e', '#c19c00', '#0037da', '#881798', '#3a96dd', '#cccccc',
      '#767676', '#e74856', '#16c60c', '#f9f1a5', '#3b78ff', '#b4009e', '#61d6d6', '#f2f2f2'
    ]
  },
  'Campbell Powershell': {
    foreground: '#cccccc',
    background: '#012456',
    cursor: '#ffffff',
    ansi: [
      '#0c0c0c', '#c50f1f', '#13a10e', '#c19c00', '#0037da', '#881798', '#3a96dd', '#cccccc',
      '#767676', '#e74856', '#16c60c', '#f9f1a5', '#3b78ff', '#b4009e', '#61d6d6', '#f2f2f2'
    ]
  },
  'Vintage': {
    foreground: '#c0c0c0',
    background: '#000000',
    cursor: '#ffffff',
    ansi: [
      '#000000', '#800000', '#008000', '#808000', '#000080', '#800080', '#008080', '#c0c0c0',
      '#808080', '#ff0000', '#00ff00', '#ffff00', '#0000ff', '#ff00ff', '#00ffff', '#ffffff'
    ]
  },
  'One Half Dark': {
    foreground: '#dcdfe4',
    background: '#282c34',
    cursor: '#ffffff',
    ansi: [
      '#282c34', '#e06c75', '#98c379', '#e5c07b', '#61afef', '#c678dd', '#56b6c2', '#dcdfe4',
      '#5a6374', '#e06c75', '#98c379', '#e5c07b', '#61afef', '#c678dd', '#56b6c2', '#dcdfe4'
    ]
  },
  'One Half Light': {
    foreground: '#383a42',
    background: '#fafafa',
    cursor: '#4f525d',
    ansi: [
      '#383a42', '#e45649', '#50a14f', '#c18301', '#0184bc', '#a626a4', '#0997b3', '#fafafa',
      '#4f525d', '#df6c75', '#98c379', '#e4c07a', '#61afef', '#c577dd', '#56b5c1', '#ffffff'
    ]
  },
  'Solarized Dark': {
    foreground: '#839496',
    background: '#002b36',
    cursor: '#ffffff',
    ansi: [
      '#002b36', '#dc322f', '#859900', '#b58900', '#268bd2', '#d33682', '#2aa198', '#eee8d5',
      '#073642', '#cb4b16', '#586e75', '#657b83', '#839496', '#6c71c4', '#93a1a1', '#fdf6e3'
    ]
  },
  'Solarized Light': {
    foreground: '#657b83',
    background: '#fdf6e3',
    cursor: '#002b36',
    ansi: [
      '#002b36', '#dc322f', '#859900', '#b58900', '#268bd2', '#d33682', '#2aa198', '#eee8d5',
      '#073642', '#cb4b16', '#586e75', '#657b83', '#839496', '#6c71c4', '#93a1a1', '#fdf6e3'
    ]
  },
  'Tango Dark': {
    foreground: '#d3d7cf',
    background: '#000000',
    cursor: '#ffffff',
    ansi: [
      '#000000', '#cc0000', '#4e9a06', '#c4a000', '#3465a4', '#75507b', '#06989a', '#d3d7cf',
      '#555753', '#ef2929', '#8ae234', '#fce94f', '#729fcf', '#ad7fa8', '#34e2e2', '#eeeeec'
    ]
  },
  'Tango Light': {
    foreground: '#555753',
    background: '#ffffff',
    cursor: '#000000',
    ansi: [
      '#000000', '#cc0000', '#4e9a06', '#c4a000', '#3465a4', '#75507b', '#06989a', '#d3d7cf',
      '#555753', '#ef2929', '#8ae234', '#fce94f', '#729fcf', '#ad7fa8', '#34e2e2', '#eeeeec'
    ]
  },
  'Dark+': {
    foreground: '#cccccc',
    background: '#1e1e1e',
    cursor: '#808080',
    ansi: [
      '#000000', '#cd3131', '#0dbc79', '#e5e510', '#2472c8', '#bc3fbc', '#11a8cd', '#e5e5e5',
      '#666666', '#f14c4c', '#23d18b', '#f5f543', '#3b8eea', '#d670d6', '#29b8db', '#e5e5e5'
    ]
  },
  'VSCode Dark Modern': {
    foreground: '#cccccc',
    background: '#1f1f1f',
    cursor: '#ffffff',
    ansi: [
      '#000000', '#cd3131', '#0dbc79', '#e5e510', '#2472c8', '#bc3fbc', '#11a8cd', '#e5e5e5',
      '#666666', '#f14c4c', '#23d18b', '#f5f543', '#3b8eea', '#d670d6', '#29b8db', '#e5e5e5'
    ]
  },
  'VSCode Light Modern': {
    foreground: '#3b3b3b',
    background: '#ffffff',
    cursor: '#000000',
    ansi: [
      '#000000', '#cd3131', '#00bc00', '#949800', '#0451a5', '#bc05bc', '#0598bc', '#555555',
      '#666666', '#cd3131', '#14ce14', '#b5ba00', '#0451a5', '#bc05bc', '#0598bc', '#a5a5a5'
    ]
  },
  'CGA': {
    foreground: '#aaaaaa',
    background: '#000000',
    cursor: '#00aa00',
    ansi: [
      '#000000', '#aa0000', '#00aa00', '#aa5500', '#0000aa', '#aa00aa', '#00aaaa', '#aaaaaa',
      '#555555', '#ff5555', '#55ff55', '#ffff55', '#5555ff', '#ff55ff', '#55ffff', '#ffffff'
    ]
  },
  'IBM 5153': {
    foreground: '#aaaaaa',
    background: '#000000',
    cursor: '#00aa00',
    ansi: [
      '#000000', '#aa0000', '#00aa00', '#c47e00', '#0000aa', '#aa00aa', '#00aaaa', '#aaaaaa',
      '#555555', '#ff5555', '#55ff55', '#ffff55', '#5555ff', '#ff55ff', '#55ffff', '#ffffff'
    ]
  }
}

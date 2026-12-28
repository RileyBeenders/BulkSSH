import { baseVersion, compareVersions } from './version'

export interface ReleaseNotes {
  version: string
  changes: string[]
}

// Shown once in the "What's new" box after an update. Every released version
// needs an entry (a test checks the one in package.json). Newest first. A beta
// uses the entry of the version it leads to.
export const RELEASE_NOTES: ReleaseNotes[] = [
  {
    version: '3.0.0',
    changes: [
      'BulkSSH 3 is the stable version of everything built since 2.0.',
      'New shortcuts: Ctrl+Shift+A connects to all devices in the tab, and Ctrl+Shift+E disconnects from them.',
      'Turn on Mirror with nothing ticked, and it ticks every device in the tab. It also says clearly when nothing is being mirrored.',
      'The shortcut list, behind the i button at the top right, has one line for each shortcut.'
    ]
  },
  {
    version: '2.6.6',
    changes: ['Very narrow terminals keep their close button.']
  },
  {
    version: '2.6.5',
    changes: [
      'The connect and disconnect buttons on a terminal are now green and red, like the ones in the device list.',
      'The icons at the top of each terminal are redrawn to one size, and fit the header in every profile.'
    ]
  },
  {
    version: '2.6.4',
    changes: ['The new info button at the top right lists the shortcuts, and how to copy and paste in a terminal.']
  },
  {
    version: '2.6.3',
    changes: [
      'Every device in the list now has its own button: green to connect, red to disconnect, and amber while it is connecting.',
      'The device list is a little wider to make room for it.'
    ]
  },
  {
    version: '2.6.2',
    changes: ['Connect to all is now below the device list, above Mirror. Once every device is connected, it becomes Disconnect from all.']
  },
  {
    version: '2.6.1',
    changes: [
      'Switch between light and dark with the new button at the top right. Each profile remembers its own.',
      'Mirror is now below the device list, and the line along the bottom is gone, which leaves more room for terminals.',
      'To run a command on several devices, tick them, turn on Mirror and type in any of their terminals. The separate command box is no longer there.'
    ]
  },
  {
    version: '2.6.0',
    changes: [
      'Terminals now always fill the whole space, however many are open: three share it equally, and the last page no longer has gaps.',
      'The new Layout button sets how many terminals each page shows and how: automatic, columns, rows, a grid, or one large. Each tab can have its own.',
      'Draw your own layouts: split the screen into zones and drag the lines between them.',
      'Slide between pages: drag the bar below the terminals, or hold Shift and scroll. Outside a terminal, scrolling is enough.'
    ]
  },
  {
    version: '2.5.2',
    changes: [
      'Each profile now has a look of its own. Default is spacious: a wider device list and larger terminal text.',
      'Dev is black, minimal and condensed, so the terminals get the room.',
      'New profile: Programmer, with a coding font and the feel of Windows 7.',
      'Customizing a profile has two new choices: Style, and the color of the main buttons.'
    ]
  },
  {
    version: '2.5.1',
    changes: [
      'A cleaner look: a slim bar across the top, flat surfaces, new icons, and terminals that fill their tiles.',
      'Connect all, Disconnect all and Add are now above the terminals, so they stay in reach with the device list hidden.',
      'Profiles and Settings moved to the top right.'
    ]
  },
  {
    version: '2.5.0',
    changes: [
      'Tabs: keep groups of devices apart, such as R&D, Servers and Misc. Each tab works like its own window, with its own terminals, connect buttons, ticks and mirroring.',
      'Right-click a device and choose Move to for another tab or a new one. In Edit list you can move several at once.',
      'Double-click a tab to rename it. Closing one keeps its devices. Ctrl+Tab goes to the next.'
    ]
  },
  {
    version: '2.4.0',
    changes: [
      'Profiles change how BulkSSH looks and how you work with it: choose Default, Dev or Deployment with the new button next to Settings.',
      'Customize a profile: colors, fonts, terminal text size, where the device list and broadcast bar sit, and more.',
      'Import and export profiles to share them. They never hold devices or passwords.',
      'The new button at the top left hides the device list.'
    ]
  },
  {
    version: '2.3.0',
    changes: [
      'A new look, with rounded tiles and one blue accent. It is light or dark, following Windows.',
      "Terminals use the colors and font of your PC's Command Prompt.",
      'Small tiles keep their buttons, and long names get more room in the device list.'
    ]
  },
  {
    version: '2.1.0',
    changes: [
      'Sign in to servers that ask for more than one thing: a key file, a password and a passphrase, in any combination.',
      'Tick The server also asks for a passphrase on a device, or just connect: BulkSSH asks when the server wants more.',
      'Connecting several devices with the same login asks for it once, now for key files too.'
    ]
  },
  {
    version: '2.0.1',
    changes: [
      'BulkSSH looks for a newer version each time it starts and asks before installing it. You can skip a release.',
      'To turn the question off, open Settings and untick Ask about updates when BulkSSH starts.',
      'The download is now simply BulkSSH-Setup.exe, whatever the version.'
    ]
  },
  {
    version: '2.0.0',
    changes: [
      'Update from inside the app: open Settings (⚙), choose Check for updates, then Update Now.',
      'Opt into betas to try new features early.',
      'Go back to an earlier version by picking it from the list under Updates.',
      "After an update, this box shows what's new. It appears only once per version."
    ]
  },
  { version: '1.0.0', changes: ['First release.'] }
]

// Notes for every version after `from`, up to and including `to`, so skipping
// a version doesn't hide its changes.
export function notesBetween(from: string, to: string, notes = RELEASE_NOTES): ReleaseNotes[] {
  const [after, upTo] = [baseVersion(from), baseVersion(to)]
  return notes.filter((n) => compareVersions(n.version, after) > 0 && compareVersions(n.version, upTo) <= 0)
}

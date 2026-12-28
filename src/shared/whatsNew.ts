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

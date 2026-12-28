# BulkSSH Project Plan

## Goal

A simple desktop UI for managing terminal sessions to many devices at once. Two ways to work:

1. **Mirror / broadcast:** keystrokes typed once are sent live to every device whose checkbox is ticked (and a one-shot "send this command line" box does the same for whole commands).
2. **Focus:** open a single session and work in it alone, like a normal terminal.

v1 supports **SSH only**. The design must leave room for other transports later (see Future roadmap).

## Scope

**In scope (v1)**
- Saved device list (name, address, port, username, auth method, optional group/tag)
- Connect/disconnect individual devices or groups
- Per-device connection status
- Device table: a number and a checkbox per device; checked devices receive mirrored keystrokes, unchecked ones do not
- Live keystroke mirroring to the checked devices
- Command-line broadcast (type a command, send to checked devices) with per-device output and exit status
- Focus mode: full interactive terminal for one device
- Paging: a setting for max devices per page, with quick navigation to other pages
- Key-based and password auth; host key verification
- Works with any device that offers an SSH shell (servers, Raspberry Pi-type boxes, network gear)

**Out of scope for v1 (planned for later, see Future roadmap)**
- Telnet and serial connections
- File transfer (SCP/SFTP)
- Port forwarding, jump hosts
- Scripting/macros, scheduling
- Multi-user sharing, cloud sync

## Tech stack (decided)

**Electron + TypeScript + `xterm.js` + `ssh2`**
- `xterm.js` gives a real terminal (colors, vim/top, resizing) for focus mode and for each tile.
- `ssh2` is a mature pure-JS SSH client and runs fine on Windows.
- SSH runs in the Electron main process; the renderer talks to it over IPC (context isolation on, no Node access in the renderer).
- Downside: a heavier install than a native app.

Chosen in Phase 0: `electron-vite` (bundler), React (UI), Vitest (tests), electron-builder (packaging).

## UI sketch

```
+--------------------------------------------------------------+
| Devices            | Page 1 / 3  [<] [1][2][3] [>]  [Focus]   |
|  #  Name      Mirror|---------------------------------------- |
|  1  router-1   [x] *|  grid: one live terminal tile per device |
|  2  pi-garage  [x] *|  (only the devices on this page)         |
|  3  nas        [ ] o|                                         |
|  4  sw-core    [x] !|                                         |
|  + Add device       |                                         |
+---------------------+-----------------------------------------+
| Broadcast: [ command line ...................... ] [Send]       |
| Mirror keystrokes: ON  (3 devices receiving)                    |
+--------------------------------------------------------------+
  * connected   o disconnected   ! error
```

- **Device table (left):** device number, name, mirror checkbox, status dot. Select-all / none / invert helpers. The table lists all devices, independent of paging.
- **Grid (right):** terminal tiles for the devices on the current page. Page size is the "max devices per page" setting.
- **Page navigation:** previous/next, numbered page buttons, and keyboard shortcuts; jumping to a device's page by clicking its row in the table.
- **Mirror mode:** when on, keystrokes typed into the active (driver) terminal are also sent to every other checked, connected device. A visible indicator shows how many devices are receiving.
- **Focus view:** click a tile or row to open that device alone, full size. Mirroring is off in focus view unless explicitly turned on.
- **Bottom bar:** one-shot command broadcast to checked devices, and the mirror-mode toggle.

## Architecture

- **Transport interface:** a small abstraction (`connect`, `write`, `resize`, `onData`, `onClose`, `close`) so the session manager never depends on SSH directly. v1 has one implementation, `SshTransport`. Telnet, serial, and SFTP slot in later without UI changes.
- **Device store:** saved devices in a local JSON file. Passwords and key passphrases are never stored there (see Security).
- **Session manager:** owns one transport per device; emits status and output events. Devices fail independently.
- **Mirror router:** takes input from the driver terminal and fans it out to the checked devices' sessions. It must handle devices that are disconnected or slow without blocking the others.
- **Broadcast runner:** runs a command line over the checked sessions in parallel with a per-device timeout, collecting output and exit codes.
- **Settings:** max devices per page, default timeouts, mirror-mode behavior. Stored in a local settings file.
- **UI layer:** device table, paged grid, focus terminal, broadcast bar. It talks only to the session manager over IPC.

## Phases

**Phase 0: Decisions and scaffold** (done 2026-10-17)
- Choose bundler/UI framework, test runner, packager; scaffold the project; add build/run/test commands to `CLAUDE.md`
- Done when: an empty app window launches with one command

**Phase 1: Single-device connect** (done 2026-10-17; also pulled in host-key trust-on-first-use from Phase 5 and keyboard-interactive auth for network gear)
- Device model and JSON store; add/edit/delete form
- Transport interface and `SshTransport`; connect to one device and show an xterm.js terminal
- Done when: an interactive shell works against a real or test SSH server

**Phase 2: Multi-device grid and paging** (done 2026-10-17)
- Device table with status dots; connect/disconnect many devices
- Grid of live tiles; settings for max devices per page; page navigation
- Done when: 10+ devices spread over several pages, each tile live, with fast page switching

**Phase 3: Mirroring and broadcast** (done 2026-10-17; broadcast uses SSH exec channels for real exit codes, with a per-device timeout setting)
- Mirror checkbox per device; mirror router fanning keystrokes out to checked devices
- Command-line broadcast with per-device output and exit status
- Done when: typing in one terminal appears on all checked devices only, and one failing device does not affect the others

**Phase 4: Focus mode** (done 2026-10-17; verified with the dev server's full-screen `tui` program — alternate screen, colours, resize, arrows, cursor reports. Still to confirm with real vim/top on a real device)
- Full-size single-device terminal (resize, copy/paste, colors); switch between grid and focus without dropping connections
- Done when: vim/top work in a focus session

**Phase 5: Safety and polish** (done 2026-10-17; host keys were already done in Phase 1. Saved secrets use Electron safeStorage, opt-in per device. Also added: recovery from renderer crashes. Export to file is unit-tested but the native save dialog was not driven end to end)
- Host key verification (prompt on first connect, warning on change)
- Credentials in the OS credential store (or key files only)
- Confirmation before mirrored or broadcast input matching a "dangerous" pattern (`rm -rf`, `reboot`, `shutdown`, ...), and a clear target count
- Reconnect on drop, command history, export output to file
- Done when: no secrets sit in plain text on disk

**Phase 6: Packaging** (done 2026-10-17; installer + portable built with an app icon. The unpacked app and portable exe were tested automatically; install, use and uninstall were tested by hand. Unsigned for now. A GitHub Actions workflow builds both on demand)
- Windows installer or portable build; README with usage

## v0.2

- **Add many devices at once** (done 2026-10-17): the device form's Host and Port boxes became one **Host(s)** box that takes a list such as `127.0.0.1:22, 127.0.0.1:23, 127.0.0.1:2222`. Each address becomes a device with the shared username and login method, and they can be connected straight away with one password prompt.

## v0.3

- **Delete many devices at once** (done 2026-10-17): an **Edit list** mode in the device list with selection checkboxes, All / None / Invert, and one confirmed **Delete N selected**, which disconnects the devices and forgets their saved passwords.

## v1.0.0

- Released 2026-10-17 as the first GitHub release (`v1.0.0`): everything above plus the Edit list / Delete controls moved to the bottom of the sidebar, and a short README.

## Version 2 (`2.A.X`)

Version 2 is built one feature at a time, and updates reach users through the in-app updater:

- **A** is the feature: each new feature is the next `A` (`2.1.0`, `2.2.0`, …).
- **X** is the revision of that feature, counted up until the feature is final (`2.1.1`, `2.1.2`, …).
- Features are worked on one by one: `A` moves on only once the current feature is final.
- A build can go out as a **beta** first: the tag `beta-v2.1.0` is the beta of 2.1.0, and only people who opted into betas are offered it. Tagging `v2.1.0` makes it **stable**, and everyone is offered it.
- When every Version 2 feature is final, the result is released as **Version 3**, the **stable** version.

| Version | Feature | Status |
| --- | --- | --- |
| 2.0.X | Updater | 2.0.1 |
| 2.1.X | Sign-in with passphrase and password | 2.1.0 |
| 2.2.X | "Trusted" on Windows | Skipped for now |
| 2.3.X | Reskin | 2.3.0 beta |
| 2.4.X | Custom UI profiles | 2.4.0 beta |
| 2.5.X | Pages (tabs) in the device menu; new design language | 2.5.2 beta |
| 2.6.X | Terminal layouts, sliding between pages | Done |
| 3.0.0 | Everything above, as the stable version | Built 2026-12-27 |
| Later | Scan for devices | Planned |

### 2.0: Updater

- Built 2026-12-26: a **Check for updates** button in Settings; when a newer GitHub release exists, **Update Now** downloads it, closes the app, runs the installer silently and reopens. The first start of a new version shows a small "What's new" box, once. 1.0.0 has no updater, so moving to 2.0.0 is one last manual install.
- Built 2026-12-26: **Opt into betas**, and a version list under Updates: **Stay up to date** or go back to an earlier version (2.0.0 or later).
- 2.0.1, built 2026-12-26: BulkSSH checks at every start and asks **Update Now**, **Later** or **Skip this release**; a setting turns the question off. The installer and portable exe have no version in their names, so one download link always gives the newest version.

### 2.1: Sign-in with passphrase and password

- Built 2026-12-26: a device can need any mix of key file (with its own passphrase), password and passphrase. Each can be ticked in the device form or the sign-in box; if it isn't, BulkSSH notices what the server asks for, asks for it, and remembers that on the device. Released 2026-12-26 as a beta, then as stable once it worked on the real servers.

### 2.2: "Trusted" on Windows

- Skipped for now (decided 2026-12-27); 2.3 onward are built first.
- Goal: no "Unblock" checkbox on work devices and no SmartScreen "More info → Run anyway" on personal ones, for both the installer and the program.
- Options found: the Microsoft Store (free developer account; Microsoft signs MSIX packages, so no warnings, but updates come through the Store), or Azure Artifact Signing (about $9.99/month, individuals in the USA and Canada; keeps the in-app updater, but the warning only fades as reputation builds). EV certificates no longer skip the warning. Both need the owner's ID check.

### 2.3: Reskin

- Follow the "Glass Tile" design of rileybeenders.com (its `DESIGN.md`): rounded tiles, floating glass bar, one cobalt accent, Instrument Sans with monospace labels.
- Light and dark follow Windows. Terminals follow the PC's own Command Prompt theme (colors and font), in both modes.
- Built 2026-12-27. The terminal text size is kept at 13 px, since Command Prompt's own 16 px leaves too few columns in a tile.

### 2.4: Custom UI profiles

- A profile holds everything about the UI and how the user interacts with it: colors and fonts, terminal look, layout. It must not change what the program does (timeouts, reconnecting, updates), and never contains devices or secrets.
- Built in: **Default** (the layout as it is now), **Dev** and **Deployment**. **Import profiles** and **Export profiles**.
- The file is versioned: in v3.0 a profile is meant to be for a task and may also open certain devices or tabs.
- Built 2026-12-27, with an editor that previews changes in the app. Built-in profiles can't be changed; customizing one saves a new profile.

### 2.5: Tabs in the device menu

- Tabs work like separate browser windows: each has its own devices, connect/disconnect buttons, terminals, pages, send-to ticks and mirroring, and they don't affect each other. Example: "R&D", "Servers", "Misc".
- Right-click a device → **Move to** → the tabs, and **New tab…**, which asks for a name.
- Built 2026-12-27: a strip of tabs across the top. The first tab always exists, and closing another moves its devices there. A moved device stays connected but loses its send-to tick, so it never joins mirroring in the new tab by surprise.

- 2.5.1, built 2026-12-27: the structure and icons follow Apple's design language (`.claude/design/apple-design.md`): a black top bar, a sub-nav with the main actions, flat surfaces with hairlines, pills for actions. Colors and fonts are unchanged for now; each built-in profile gets its own theme next.

- 2.5.2, built 2026-12-27: each built-in profile has its own theme on the shared structure. **Default** is spacious (`default-design.md`), **Dev** black, minimal and condensed (`dev-design.md`), and the new **Programmer** a mix of the two: Default's colors, always light, with a coding font and Windows 7 shapes. **Deployment** stays, in Default's style with orange. Custom profiles can pick any of the styles.

### 2.6: Terminal layouts

- Terminals always use the whole screen: three open terminals become three equal columns or rows, whichever gives them more room.
- Control in the spirit of PowerToys' FancyZones: the number of terminals per page and their arrangement, per tab, from templates or zones the user draws.
- Pages slide: a bar below the terminals, or the wheel. Shift+wheel was chosen over Alt+wheel because it is what browsers and Office use for sideways, and terminals already use Alt+wheel to scroll faster.
- Built 2026-12-27. Moved ahead of the scan, which comes after 3.0.
- 2.6.1, built 2026-12-27: a light/dark button next to Profiles, remembered per profile. The line along the bottom is gone: **Mirror** sits below the device list, and commands are typed in a terminal. That also removes the one-shot broadcast with exit codes from the UI.
- 2.6.2, built 2026-12-27: one button above Mirror, **Connect to all**, which becomes **Disconnect from all** once every device in the tab is connected.
- 2.6.3, built 2026-12-27: a button on every device in the list: green **Connect**, amber **Connecting...** that can't be pressed, red **Disconnect**.
- 2.6.4, built 2026-12-27: an info button right of Settings, listing the shortcuts and how to copy and paste.
- 2.6.5, built 2026-12-27: connect and disconnect on a tile are green and red, and the header icons are one size and scale with the header.

### 3.0: Stable

- Built 2026-12-27: all of Version 2, plus shortcuts to connect to all devices (**Ctrl+Shift+A**) and disconnect from them (**Ctrl+Shift+E**), a shortcut box with one line per shortcut, and a new README.

### Later: Scan for devices

- Enter a range of IP addresses, a username and one or more passwords; different devices may use different passwords, so each is tried until one works, at most 5 per device.
- First find devices without signing in, then approve all new host keys in one list, then sign in. A password is only sent to an approved device.
- Found devices are connected but not saved. A green **SAVE** button at the top right of the tile names the device and picks its tab.

## Future roadmap (after v1)

Each item builds on the transport interface or session manager:
1. **Telnet:** a `TelnetTransport`; nearly identical UI. Note it is unencrypted, so warn in the UI.
2. **Serial:** a `SerialTransport` (COM port, baud rate, parity, etc.); needs a native serial library and port-picker UI.
3. **SCP/SFTP:** file transfer to one or many devices; a separate file panel using the existing SSH connections.
4. **Jump hosts and port forwarding**
5. **Scripting/macros and scheduling**
6. **Multi-user sharing, cloud sync** (lowest priority)

## Testing

- Local SSH test targets (e.g. Docker `openssh-server` containers) so tests never touch real devices
- Unit tests for the device store, mirror router and broadcast runner (fan-out, slow or dead devices, partial failure)
- Manual checklist for the UI, paging, and focus mode

## Security notes

- Never log or commit credentials, hosts, or keys.
- Store secrets only in the OS credential store; prefer key-based auth.
- Never silently accept unknown or changed host keys.
- Mirroring and broadcast are powerful, so only send to checked devices and always show how many are receiving. Turning Mirror on with none checked checks all of the tab's (decided 2026-12-27).

## Open questions

1. **Jump hosts / auth (answer pending):** Do you ever reach a device only *through* another SSH machine (a "jump host" or "bastion"), rather than connecting to it directly? And do your devices use SSH keys, passwords, or both? Jump hosts are deferred to the roadmap, but the answer affects how credentials are stored in v1.

## Decisions

- **Mirror mode input:** click a tile (the "driver") and type in it; keystrokes also go to every other checked, connected device.
- **Default page size:** 6 devices per page (3x2 grid), changeable in settings.

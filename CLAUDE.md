# BulkSSH

A Windows desktop app for working with many SSH devices at once. [README.md](README.md) is a deliberately short overview (features, install, quick start, shortcuts, build); keep it brief and in step with the app.

## Project status

Phases 0–5 are done: saved devices, password/key auth, host-key trust, a paged grid of live terminal tiles, keystroke mirroring, command broadcast with per-device exit codes, a full-size focus view with copy/paste, confirmation of risky commands, opt-in saved passwords (OS-encrypted), auto-reconnect, command history, export, and recovery from renderer crashes. Phase 6 (packaging) is done too, and so are the v0.2/v0.3 additions (multi-host add, bulk delete). Released as 1.0.0, then 2.0.0 (in-app updater), which starts Version 2; **2.0.1** adds the update question at start, **2.1.0** sign-in with several secrets (key file, password, passphrase), **2.3.0** the new look, **2.4.0** UI profiles, **2.5.0** device tabs, **2.5.1** the Apple-style structure, **2.5.2** a look of its own for each profile, **2.6.0** terminal layouts and sliding between pages, **2.6.1** a light/dark button and Mirror in the device list instead of the broadcast bar, **2.6.2** one Connect to all / Disconnect from all button, **2.6.3** a Connect / Disconnect button on every device, **2.6.4** a box with the shortcuts, and **2.6.5** green and red buttons and evenly sized icons on the tiles. **3.0.0** is all of that as the stable Version 3, with shortcuts for connecting and disconnecting everything (2.2 is skipped for now). Later ideas are in the plan's Future roadmap (telnet, serial, SFTP, …). The plan is in [.projectPlan/PLAN.md](.projectPlan/PLAN.md); read it before making architectural decisions.

## Versioning

- Version 2 was `2.A.X`: `A` the feature, `X` its revision. The result is **Version 3**, the stable version, starting at `3.0.0`. The feature table is in the plan; keep it current.
- **Tags decide what a release is:** `beta-v2.1.0` is a beta (offered only to users who opted in), `v2.1.0` is stable (offered to everyone). Other tags are ignored by the app.
- `package.json` holds the plain number (`2.1.0`) for both. `release.yml` builds a `beta-v2.1.0` tag as version `2.1.0-beta`, which sorts below `2.1.0`, so beta users are offered the stable release. Promoting a beta is a new `v2.1.0` tag and a new build, never a renamed release: a renamed one would still call itself a beta. A second beta needs the next `X`.
- Mark betas as pre-release on GitHub so the README's "latest release" link stays on stable (the app itself ignores that flag). The release checklist is under [Updates](#updates).

## Stack

- **App:** Electron + TypeScript, React for the UI
- **Terminal / SSH:** `@xterm/xterm` + `@xterm/addon-fit` (terminal UI) + `ssh2` (SSH client, pure-JS; its optional native crypto build is skipped)
- **Bundler:** `electron-vite` (Vite for main, preload and renderer)
- **Tests:** Vitest
- **Packaging:** electron-builder (Windows NSIS installer + portable)

v1 is SSH only, but all connections go through a transport interface so telnet, serial, and SFTP can be added later (see the Future roadmap in the plan). Do not couple UI or session code directly to `ssh2`. SSH runs in the Electron main process and the renderer reaches it over IPC.

## Commands

- `npm run dev`: run the app with hot reload
- `npm run typecheck`: type-check main/preload and renderer separately
- `npm test`: run Vitest once (`npm run test:watch` to watch)
- `npm run build`: typecheck and build to `out/`
- `npm run dist`: build `dist/BulkSSH-Setup.exe` (per-user NSIS installer) and `dist/BulkSSH-portable.exe`. The names never hold a version: README links to `releases/latest/download/<name>`
- `npm run icon`: regenerate `build/icon.png` from `scripts/generate-icon.mjs` (no dependencies)
- `npm run dev:ssh`: local SSH server on `127.0.0.1:2222` for manual testing (`-- --count 4` for 2222–2225, `-- --password <pw>` to change the password, `-- --login key,password,passphrase` for a login with several steps in that order; passphrase `phrase`, any key). Any username, password `dev` by default. It runs a fake shell, never a real one; the same commands work over exec with real exit codes (`hostname`, `size`, `sleep <s>`, `fail [code]`, `fail-on <device number>`, …). `tui` is a full-screen test program (alternate screen, resize redraw, colours, arrow keys, cursor-position query) standing in for vim/top; `drop` cuts the connection to exercise auto-reconnect. Its host key lives in `.dev-ssh/` (gitignored).

The Electron binary downloads itself on first run if missing (`node node_modules/electron/install.js` forces it).

## Layout

- `src/main/`: Electron main process
  - `index.ts`: window, host-key confirmation dialogs, permission handler (only clipboard read/write allowed), renderer-crash reload, `safeStorage` cipher, wiring
  - `ipc.ts`: all IPC handlers; validates every argument and rejects other senders
  - `sessionManager.ts`: one session per device (keyed by deviceId), credentials (explicit, saved, or none), host-key checks, auto-reconnect, `writeMany` (mirroring), `exec` (runs one command with an exit code; no UI since 2.6.1; never throws, returns `{ ok: false }` instead) and `snapshot` (live sessions, for a reloaded window)
  - `updater.ts` (update logic, no Electron imports so it is testable), `updateEngine.ts` (the GitHub and electron-updater wiring), `releases.ts` (reads GitHub's release list), `whatsNew.ts` (which release notes to show on this start)
  - `transport/`: `Transport` interface + `SshTransport`, with `sshLogin.ts` choosing what to send at each login step; new protocols go here. `exec` is optional on the interface (serial won't have it)
  - `deviceStore.ts`, `knownHosts.ts`, `settingsStore.ts`, `credentialStore.ts`, `profileStore.ts`, `tabStore.ts`, `layoutStore.ts`, `jsonFile.ts`: JSON persistence in Electron's `userData` folder (`devices.json`, `known_hosts.json`, `settings.json`, `credentials.json`; `appState.ts` writes `app-state.json`)
- `src/preload/`: the only renderer bridge, exposed as `window.bulkssh`; types in `index.d.ts`
- `src/renderer/src/`: React UI
  - `App.tsx`: state for devices, open tiles, paging, the active tile, focus view, the password-prompt queue, the checked ("send to") set, and mirror mode; installs the mirror input handler; all app shortcuts go through `handleShortcut`
  - `terminals.ts`: one xterm instance per device, kept outside React; tiles attach/detach its DOM node, so page switches keep scrollback and don't resize terminals. Typed input goes through a replaceable handler (`setInputHandler`). App shortcuts and clipboard keys (from `@shared/keys`) are kept from reaching the device; right-click copies the selection or pastes
  - `components/`: `DeviceList`, `Stage` (the pages of terminals and the slide bar), `Tile`, `Pager`, `LayoutDialog`, `LayoutEditor`, `ConfirmDanger`, `DeviceForm`, `SecretPrompt`, `SettingsDialog`, `InfoDialog`, `UpdateSection`, `UpdatePrompt`, `WhatsNew`, `Modal`, `TerminalView`
  - `pageWheel.ts`: the wheel over the terminals (the rules are in `@shared/wheel`)
- `src/shared/`: pure TypeScript shared by all processes, imported as `@shared/...` (`device.ts`, `hosts.ts`, `session.ts`, `paging.ts`, `layout.ts`, `wheel.ts`, `settings.ts`, `mirror.ts`, `keys.ts`, `danger.ts`, `update.ts`, `version.ts`, `whatsNew.ts`, `terminalTheme.ts`, `terminalSchemes.ts`, `jsonc.ts`, `profile.ts`, `tabs.ts`, `names.ts`)
- `tests/`: Vitest tests. `tests/helpers/sshServer.ts` is an in-process ssh2 server used by `sessionManager.test.ts`
- `scripts/dev-ssh-server.mjs`: the `npm run dev:ssh` server

## Adding devices

- The device form has one **Host(s)** box instead of host + port: `parseHostList` in `src/shared/hosts.ts` reads `host`, `host:port`, `[ipv6]:port` and bare IPv6, separated by commas/semicolons/whitespace, stripping quotes and backticks and dropping duplicates (max 500). `planDevices` names them (`<name>-1…`, or the address) and reuses saved devices with the same address + username. `formatHost` turns a saved device back into the box text (port only when not 22).
- Saved devices still have exactly one host and port; editing accepts one address only. The data model and `devices.json` are unchanged.
- A bulk add with "Connect after adding" goes through `connectMany`, the same path as Connect to all; prompts queued by a bulk action start with "Also use for the other devices" ticked.
- **Edit list** mode (`selecting` / `selected` in `App.tsx`; its button is at the bottom of the sidebar, and in the mode that bottom bar becomes **Delete N selected** / **Done**) swaps each row's send-to checkbox and buttons for a selection checkbox; **Delete N selected** confirms in `ConfirmDelete` and calls `devices:deleteMany`. The main process disconnects each device and forgets its saved secret, then `DeviceStore.deleteMany` writes once. `forgetDevices` in `App.tsx` is the single place that clears a deleted device from renderer state (tiles, prompts, send-to, selection, line trackers); use it for any new delete path.

## Grid behavior

- Pages cover *open* devices (ones with a tile), ordered by device number, not all saved devices. A tile stays after its device disconnects until the user closes it.
- Terminals always fill the space: `arrange` in `src/shared/layout.ts` makes a layout for the number of terminals on each page (see [Layouts](#layouts)). A page keeps its own arrangement, so turning pages never resizes terminals.
- `Stage` puts the pages side by side on a strip that slides, and mounts only the page in view and its neighbors (`inert`, so nothing out of view can take the focus). `page` in the tab's view is the only truth; the slide bar's position in between lives in `Stage` until it is let go.
- Wheel over the terminals (`src/shared/wheel.ts`): Shift+wheel or a sideways swipe turns the page anywhere, the plain wheel only outside a terminal, one page per notch or swipe. In focus view it steps devices. Ctrl and Alt with the wheel are left alone (xterm scrolls faster with Alt).
- Each device row has a `ConnectButton`: green **Connect**, red **Disconnect**, and a disabled amber **Connecting...** while connecting or reconnecting (the tile's stop button or the right-click menu cancels those). Edit and delete appear on hover, before it.
- **Connect to all** sits above Mirror at the bottom of the device list (in the sub-nav while the list is hidden) and becomes **Disconnect from all** once every device in the tab is connected. With only some connected, a small stop button next to it disconnects those.
- It queues password prompts one at a time; the prompt offers to reuse the password for the other waiting devices. The password lives only in that call, never in state.
- Host-key dialogs are queued in the main process so bulk connects never stack them.

## Layouts

- A layout is a tree of splits and zones (`LayoutNode`), one zone per terminal in reading order of the tree. Zones always cover everything; with fewer terminals, `keepFirst` drops the last zones and their neighbors take the space.
- Templates: `auto` (closest to 80×24 per terminal; two or three are always equal strips), `columns`, `rows` (both up to 8), `grid`, `main`. `auto` measures the whole workspace, so the slide bar coming or going doesn't rearrange terminals.
- `layouts.json` (`LayoutStore`) holds the user's own layouts and each tab's choice. Terminals per page: the tab's own number, else the profile's, else Settings; an own layout has as many as it has zones.

## Mirroring

- The checkbox on each device row is the "send to" set. It starts empty and is not saved.
- Mirror mode (button or Ctrl+Shift+M): input typed into any tile goes to that tile plus every other checked, *connected* device, as one `session:writeMany` IPC per keystroke. Terminal replies (cursor reports, device attributes, focus and mouse events, OSC/DCS replies) are filtered by `isTerminalReport` and go only to the tile they came from; keep that filter when touching input handling.
- The **Mirror** button is at the bottom of the device list, with a line below it that says how many devices are receiving while it is on (`mirrorStatus`). On with nobody receiving, the button is only an outline and the line says why, with **Tick all** when no other device is ticked. Turning it on with nothing ticked ticks every device in the tab (`toggleMirror`), so what receives is always visible in the list; it never changes ticks the user made. With the list hidden, the button moves to the sub-nav while mirroring is on: it must never be out of sight then.
- The broadcast bar (one command to all checked devices, with exit codes) was removed in 2.6.1. `session:exec` and the `broadcastTimeoutSec` setting are still there, unused by the UI.

## Focus view and keys

- Focus view shows one open device full size using the *same* xterm instance (its DOM node moves), so the device gets a resize and scrollback is kept. Entering it turns mirroring off; leaving restores the earlier setting unless mirroring was turned on again in focus.
- Shortcuts, all defined in `src/shared/keys.ts` and unit-tested: Ctrl+Tab / Ctrl+Shift+Tab (next/previous tab), Ctrl+PageUp/PageDown (page, or previous/next device in focus view), Ctrl+Shift+A (connect to all), Ctrl+Shift+E (disconnect from all), Ctrl+Shift+M (mirror), Ctrl+Shift+F (focus view). Not Ctrl+Shift+D: Windows Terminal opens a pane with it, so habit would cut every connection. Clipboard: Ctrl+Shift+C / Ctrl+Insert copy, Ctrl+Shift+V / Shift+Insert paste, Ctrl+C copies only when text is selected (otherwise it is ^C), right-click copies or pastes. Plain Ctrl+V is left to the device. `InfoDialog` lists them for the user so change it along with them. Don't claim new keys that full-screen programs (vim, less, top, readline) need.
- Pastes go through `term.paste()`, so they are bracketed-paste aware and mirrored like typing.

## Safety

- `src/shared/danger.ts` lists risky commands (rm -r, reboot/shutdown, mkfs, dd, recursive chmod, firewall flushes, interface down, user/password changes, package removal, and network-gear reload/erase). Unix rules match only in command position (line start, after `;` `&` `|` `(` `$(` or `sudo`/`doas`) and are case-sensitive; network-gear rules are case-insensitive. Add a test in `tests/danger.test.ts` for every rule change, including a false-positive case.
- While mirroring, a per-device `LineTracker` rebuilds the typed line from keystrokes; an Enter that would submit a risky line to several devices is held until confirmed in `ConfirmDanger` (Cancel is focused). Lines recalled from history or edited with arrows/tab are marked uncertain; risky text that never appears in the tracked line (e.g. recalled with Up) can't be caught.
- Auto-reconnect (setting, default on): 5 tries at 2/5/10/20/30 s. It reuses the last good password from memory (never disk), stops on wrong password or rejected host key, and is cancelled by Disconnect. Status `reconnecting` counts as live in the UI.
- If the renderer crashes, the main process reloads it and the page re-adopts live sessions via `session:list`; scrollback from before the crash is lost.

## Updates

- At every start `updater.check(true)` looks for a newer version and, unless it was skipped, `UpdatePrompt` asks **Update Now**, **Later** (ask next start) or **Skip this release** (`skippedVersion` in `app-state.json`; a newer one asks again). A failed check at start is silent. The setting `askUpdatesOnStart` (default on) turns the check at start off. Settings → **Check for updates** works either way. Nothing is downloaded or installed unless the user clicks.
- The question waits for other dialogs to close, and **Later** has the focus, so a stray Enter typed for a terminal can't restart the app. Going back to an older version marks the newest known one as skipped, so the next start doesn't ask to undo it. The state lives in `Updater` in the main process (`update:changed` events), so closing Settings mid-download loses nothing. The renderer can only trigger a check, or name a version that check listed; it never chooses a URL.
- A check reads the release list from GitHub's API (60 requests an hour per network, no login) and keeps releases with a valid tag and a `latest.yml`; 1.0.0 has none, so it isn't offered. `electron-updater` is then pointed at the chosen release's own files, checks the installer against the SHA-512 in `latest.yml`, and runs it with `--updated /S --force-run` (silent, then reopen). The portable exe can't replace itself, so it opens that release's page.
- The version list offers **Stay up to date** (newest allowed version, never an automatic downgrade) or any listed version, including older ones. **Opt into betas** (`betaUpdates`) saves at once and clears the last check, so betas show after the next one.
- What's new: `takeWhatsNew` compares the running version with `lastVersion` in `app-state.json` and records it immediately, so notes show on one start only. Fresh installs show nothing. It is skipped when running from source.
- **Every release needs:** the new version in `package.json` and `README.md` (badge and overview), an entry in `RELEASE_NOTES` (`src/shared/whatsNew.ts`, enforced by a test), a `v<version>` or `beta-v<version>` tag, and the installer, its `.blockmap` and `latest.yml` **from the same build** attached to the release. Without `latest.yml` the app doesn't list the release.
- To test without a real release: package with `--win dir -c.extraMetadata.version=<x>`, write `resources/app-update.yml` with a different `updaterCacheDirName`, and start it with `--host-resolver-rules` mapping `api.github.com:443` and `github.com:443` to a local HTTPS server plus `--ignore-certificate-errors`. Serve a release list and a `latest.yml` pointing at a stand-in exe.

## Look

- The structure follows Apple's design language, `.claude/design/apple-design.md`; each profile's **style** adds colors and fonts from another file there: `calm` (Default, Deployment) from `default-design.md`, `technical` (Dev) from `dev-design.md`, `retro` (Programmer) is Windows 7 in Default's colors. `LightGreen-design.md` is unused so far.
- `styles.css` derives everything from five seeds (`--paper`, `--white`, `--ink`, `--accent`, which marks things, and `--action`, which fills main buttons): use the ramp and washes defined there instead of picking grays or a second hue. Status colors (with `--ok-fill`, `--err-fill` and `--busy-fill` for filled buttons) and the mirror amber are the only exceptions. The file describes the calm style; the `[data-style]` sections near its end change only type and finish. `--mono` is for small notes only.
- Layout is edge to edge: the top bar (`TabStrip`: tabs, light/dark, Profiles, Settings, info), the sub-nav (where you are, paging, Layout, Add), then the device list and terminals, down to the bottom edge. Neighbors differ in surface with a hairline between.
- Tile header buttons (`.tile-actions`) take their size from `--tile-button` and `--tile-icon`, set per density. Icons are drawn to fill about 10.5 of the 16 units, centered on 8,8; keep new ones to that.
- Buttons: `primary` (a pill, the main action), `link` (quiet text action), plain (gray, `--r`), round for acting on one device; in a dialog's `.actions` they are all pills. All shrink to 0.95 when pressed. Radii are `--r-sm` rows, `--r` buttons and fields, `--r-lg` cards.
- No gradients (except in the retro style, where they are the point), and one shadow (`--shadow`), only for dialogs and menus. Use `--bold`, `--display` and `--mono` rather than a weight or font: each style sets its own.
- Spacing comes from `data-density`: `spacious` (falls back to roomy in small windows), `roomy`, `compact`.
- Fonts (Hanken Grotesk, Newsreader, JetBrains Mono, Inter, Geist Mono; Consolas comes with Windows) are bundled from `@fontsource-variable`, since the CSP allows no web fonts. Icons are in `components/Icon.tsx`; don't use symbol characters.
- Light and dark follow Windows through `prefers-color-scheme`.
- Terminals look like the PC's Command Prompt: `src/main/consoleTheme.ts` reads Windows Terminal's `settings.json` (or the classic console's registry key when that is the default terminal), and the pure parsing is in `src/shared/terminalTheme.ts`. It only reads. `terminalSchemes.ts` holds Windows Terminal's built-in schemes, copied from its `defaults.json`.
- Don't use the class name `terminal` for our own elements: xterm puts it on its root element.

## Tabs

- Each tab works like a separate window: its devices, pages, active tile, focus view, send-to ticks, mirroring and Edit list are its own. That state is a `TabView` per tab in `App.tsx` (`tabView.ts`); `setter('page')` and the like change the current tab unless given another. Mirroring must never reach a device in another tab (`mirrorTargetsOf`).
- A device is in exactly one tab. `tabs.json` (`TabStore`) lists the tabs and the devices outside the main one, so `devices.json` is unchanged and older versions still work. The main tab always exists; closing another moves its devices there.
- Moving keeps the connection and scrollback but clears the send-to tick (`withoutDevices`). Devices are numbered within their tab.
- Sessions, open tiles (`openIds`), sign-in prompts and settings are shared by all tabs.

## UI profiles

- A profile (`src/shared/profile.ts`) covers looks, layout and interaction only. It must never change what the app does (timeouts, reconnecting, updates) and never hold devices or secrets; `normalizeProfile` copies known fields only, so nothing else can slip into an exported file.
- `ProfileStore` (`profiles.json`) keeps the user's own profiles and the active id. **Default**, **Dev**, **Programmer** and **Deployment** are in code and can't be changed; saving one creates a new profile. Default is the app's normal look: when `styles.css` seeds change, change it too.
- `profileStyle.ts` applies a profile as CSS variables plus `data-style` / `data-density` / `data-list`, and passes terminal options to `terminals.ts`. Light, dark or follow Windows is `nativeTheme.themeSource`, set in the main process.
- The light/dark button changes `modes` in `profiles.json`, one choice per profile and never part of the profile or its export. It is dropped once it equals what the profile asks for, so Default goes back to following Windows. Saving a profile clears it.
- New fields need a default in `normalizeProfile`. Raise `PROFILE_VERSION` only when older apps would misread a file. A later version may add devices or tabs to open.

## Signing in

- A device's main login is a password or a key file. `auth.password` / `auth.passphrase` (only present when `true`) mark what the server asks for on top; `extraSecrets`, `allExtras` and `withExtras` in `src/shared/device.ts` are the only places that read or build them.
- Three secrets, never mixed up: `keyPassphrase` only unlocks the key file locally and must **never be sent to a server**; `password` and `passphrase` are sent.
- `SshLogin` follows the methods the server still accepts (`ssh2`'s default handler tries each method once in a fixed order, so it can't do key-then-password). Server questions are matched by their text; a secret is used once per attempt.
- When the server asks for something that wasn't given, `connect` returns `wants`; the prompt then asks for everything known so far, and a successful login saves the extra on the device (`rememberExtras` in `App.tsx`). Question text comes from the server, so control characters are stripped before it is shown.

## Secrets and host keys

- Passwords and key passphrases are asked for at connect time. They are written to disk only if the user ticks "Remember", and then only as `safeStorage` ciphertext in `credentials.json` (DPAPI-protected key on Windows). The renderer never receives a saved secret, only which devices have one (`credentials:status`). A saved secret the device rejects is deleted, and so are a device's saved secrets when its login type or key file changes. In `credentials.json`, `secrets` holds the main secret exactly as versions before 2.1 expect (users can go back to them) and `extras` the rest. `devices.json` holds only host, port, username and key *path*.
- Host keys are trust-on-first-use: unknown keys and changed keys both show a native dialog in the main process (the renderer cannot answer it). Never add a path that accepts keys silently.

## Gotchas

- `ssh2`'s `utils.generateKeyPairSync('ed25519')` produces a malformed key about 1 time in 200 (OpenSSH rejects it too). Tests use `generateKeys()` from the test helper, which retries. Real keys from `ssh-keygen` are unaffected.
- On Windows, stopping an `npm run dev:ssh` background task kills `npm` but can leave the `node` child listening on 2222+. A later server then fails with `EADDRINUSE` while the app silently talks to the old one. Check for and stop leftover `dev-ssh-server.mjs` processes before restarting it.
- CDP mouse events: send `mouseReleased` with `buttons: 0`, or xterm treats the drag as still in progress and the selection runs to the end of the screen.
- When driving the Electron window over CDP for checks, a window hidden behind others reports `visibilityState: hidden` and xterm stops repainting. Launch with `--disable-features=CalculateNativeWinOcclusion --disable-backgrounding-occluded-windows`, and use `--user-data-dir=<temp dir>` so test devices don't land in the real app data.

## Packaging

- `electron-builder.yml`: NSIS (per-user, no admin) + portable, icon `build/icon.png`, `npmRebuild: false` (ssh2's optional native addons are never built, so no C++ toolchain is needed). Uninstall keeps `%APPDATA%\bulkssh`.
- Only `ssh2` and `electron-updater` are runtime dependencies; everything the renderer uses (React, xterm) is bundled by Vite and belongs in `devDependencies`, so it isn't copied into the package a second time. Anything the main process `require`s at runtime must be in `dependencies`.
- Builds are not code-signed (SmartScreen warns). `.github/workflows/release.yml` builds both exes on manual dispatch or a `v*` tag and uploads them with `latest.yml` and the blockmap as a workflow artifact; it does not publish a release.
- To check a packaged build, run `dist/win-unpacked/BulkSSH.exe` (same flags as the CDP gotcha below work). Don't run the installer on the dev machine unasked: it adds shortcuts and an uninstall entry.

## Electron security rules

- Keep `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, and the CSP in `src/renderer/index.html`.
- Expose only narrow, typed functions through the preload; never expose `ipcRenderer` itself.
- Keep pure logic in `src/shared/` so it is unit-testable without Electron.

## Tooling notes

TypeScript 7: `baseUrl` is removed, so `paths` entries must be relative (`./src/...`). Config files are `.mts` (ESM) and use `import.meta.dirname`, not `__dirname`.

## Conventions

- Platform is Windows 11; the primary shell is PowerShell, Git Bash is also available.
- Do not commit credentials, hosts files, private keys, or any real SSH target details. This tool will handle sensitive connection data, so keep secrets out of the repo and out of logs.
- Commit messages and PR descriptions can be drafted with the `/write-commit` and `/write-merge` skills.

## `.claude/` contents

- `.claude/skills/`: project skills, mostly front-end design and animation helpers (`design-brief`, `brief-to-tasks`, `design-flow`, `design-review`, `design-tokens`, `frontend-design`, `information-architecture`, `grill-me`, `animate`, `improve-animations`, `review-animations`, `find-animation-opportunities`, `animation-vocabulary`, `apple-design`, `emil-design-eng`, `mobile-native`, `redesign-existing-projects`, `pick-ui-library`, `prototype`, `write-commit`, `write-merge`). The design skills apply to the renderer UI.
- `.claude/launch.json`: one `dev` config that runs `npm run dev` and previews the renderer at `http://localhost:5173` (port pinned with `strictPort` in `electron.vite.config.mts`). In a plain browser `window.bulkssh` is undefined, so renderer code must tolerate a missing bridge (`window.bulkssh?.…`); anything that needs the main process (SSH, IPC) can only be verified in the Electron window that `npm run dev` also opens.

<p align="center"><img src="build/icon.png" width="96" alt="BulkSSH icon"></p>

# BulkSSH

> A Windows app for working in many SSH sessions at once: servers, Raspberry Pis, routers and switches.

![Build](https://img.shields.io/github/actions/workflow/status/RileyBeenders/BulkSSH/ci.yml?branch=main&label=build)
![Version](https://img.shields.io/badge/version-v3.0.0-blue)

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Getting started](#getting-started)
- [Usage](#usage)
- [Security](#security)
- [Development](#development)
- [Support](#support)
- [License](#license)

## Overview

**Current version:** v3.0.0, the stable release.

BulkSSH opens a live terminal for every device and fills the screen with them. Type in one terminal, or turn on Mirror and type in every ticked device.

**In scope:** SSH terminals on Windows.

**Out of scope for now:** telnet, serial and SFTP file transfer.

## Features

- **Add many devices at once:** enter a list such as `10.0.0.5, 10.0.0.6:2222, switch.local` and sign in to all of them with one password.
- **Any login:** password, key file, passphrase, or a mix for servers that ask for more than one.
- **Mirror:** what you type in one terminal also goes to every ticked device.
- **Layouts:** terminals always fill the space, as columns, rows, a grid, one large, or zones you draw. Each tab has its own.
- **Pages:** slide between pages of terminals, or show one terminal at full size.
- **Tabs:** keep groups of devices apart.
- **Profiles:** Default (spacious), Dev (condensed), Programmer (Windows 7 style) and Deployment (many devices). Customize, import or export them.
- **Light and dark:** follows Windows, or switch at the top right.
- **Reconnects:** dropped connections come back by themselves.
- **Updates:** BulkSSH asks when there is a newer version. You can opt into betas or go back to an earlier version.

## Getting started

### Install

| Download | Use it when |
|---|---|
| [BulkSSH-Setup.exe](https://github.com/RileyBeenders/BulkSSH/releases/latest/download/BulkSSH-Setup.exe) | You want it installed. No admin rights needed. |
| [BulkSSH-portable.exe](https://github.com/RileyBeenders/BulkSSH/releases/latest/download/BulkSSH-portable.exe) | You want a single file. Updates open the download page. |

The app isn't code-signed, so Windows warns on the first run. Choose **More info**, then **Run anyway**.

### First connection

1. Choose **Add**. Enter one or more addresses, a username, and how you sign in.
2. Check the host key that BulkSSH shows, and trust it if it is right.
3. Use the green **Connect** and red **Disconnect** buttons for one device, or **Connect to all** below the list.
4. To type into several devices, tick them and turn on **Mirror**. With none ticked, it ticks them all.

## Usage

The **i** button at the top right shows these shortcuts in the app.

| Action | Keys |
|---|---|
| Paste | Right-click or Ctrl+Shift+V |
| Copy selected text | Right-click or Ctrl+Shift+C |
| Connect to all | Ctrl+Shift+A |
| Disconnect from all | Ctrl+Shift+E |
| Mirror on or off | Ctrl+Shift+M |
| Turn the page | Shift+Scroll |
| Next or previous page | Ctrl+PageDown or Ctrl+PageUp |
| Next or previous tab | Ctrl+Tab or Ctrl+Shift+Tab |
| One terminal at full size | Ctrl+Shift+F |

## Security

- Host keys are never accepted silently. BulkSSH also warns when a known key changes.
- Passwords are saved only if you tick **Remember**, encrypted with your Windows account.
- Risky commands such as `reboot` or `rm -r` need confirming before Mirror sends them to several devices.
- Devices and settings stay on your PC, in `%APPDATA%\bulkssh`.

## Development

Needs Windows and Node.js 24 or later. Run `npm install` first.

| Task | Command |
|---|---|
| Run the app | `npm run dev` |
| Run the tests | `npm test` |
| Build the installer and portable app into `dist/` | `npm run dist` |
| Start four fake SSH devices to try it on | `npm run dev:ssh -- --count 4` |

The fake devices listen on `127.0.0.1`, ports 2222 to 2225. Sign in with any username and the password `dev`.

## Support

Report bugs and ask for features in [Issues](https://github.com/RileyBeenders/BulkSSH/issues).

## License

Copyright © 2026 Riley B. All rights reserved.

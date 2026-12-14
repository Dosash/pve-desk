# PVE Desk

**English** · [Русский](Language/README.ru.md) · [Deutsch](Language/README.de.md) · [Español](Language/README.es.md) · [简体中文](Language/README.zh-CN.md)

PVE Desk is an independent Windows x64 desktop client for Proxmox VE. You can monitor node load, manage virtual machines and create LXC containers from one window. The interface is available in English, Russian, German, Spanish and Simplified Chinese.

[![Demo node overview with CPU and memory usage, storage and guests](docs/screenshots/en/pinned-guests.png)](docs/screenshots/README.md)

[View all 32 screenshots](docs/screenshots/README.md). Server addresses, accounts, metrics and logs in the gallery are fictional. The gallery lists the version for each group of images.

## Installation

1. Download the Windows installer (`PVE-Desk-Setup-<version>-x64.exe`) or the portable ZIP (`PVE-Desk-Portable-<version>-x64.zip`) and `SHA256SUMS.txt` from the [latest release](https://github.com/Dosash/pve-desk/releases/latest).
2. To verify the download, run `Get-FileHash .\PVE-Desk-Setup-1.8.0-x64.exe -Algorithm SHA256` in PowerShell, using the name of the file you downloaded. Compare the result with the entry in `SHA256SUMS.txt`. The version 1.8.0 installer is unsigned.
3. Choose your language in the installer. For the portable version, extract the entire ZIP to a writable folder, run `PVE Desk.exe`, and choose a language on first launch. The portable version keeps its profile in the adjacent `data/` folder. On first launch, enter the hostname or IP address of your Proxmox VE node. The default port is 8006. You can also specify a port or enter a full HTTPS URL.
4. Sign in with your Proxmox account. If you omit the authentication realm, PVE Desk appends `@pam`. If your account uses TOTP, enter the current code from your authenticator app when prompted. For other second factors, use the Proxmox web interface.

To update, open the release from **Update available** and compare the SHA-256 of the new download with its entry in `SHA256SUMS.txt`. Quit the copy you are updating, using its tray menu if needed. To update an installed copy, run the new installer. If the installed version is 1.6.0 or earlier, first quit all other copies of PVE Desk, including portable copies in the tray. This one-time step lets the old uninstaller finish safely. For a portable copy, extract the ZIP to a new, empty, writable folder and copy the entire old `data/` folder next to the new EXE. Launch it on the same Windows account and check that your saved servers and settings appear before removing the old folder.

[![Five language choices on the portable app’s first launch](docs/screenshots/en/portable-language.png)](docs/screenshots/en/portable-language.png)

## Node and guest overview

The overview shows node metrics, storage usage and pinned guests. Click a star to pin a guest. With none pinned, you see the first five. In a cluster, switch nodes in the header without leaving the current view.

Hover over the chart to see CPU and RAM usage at a given time in the past hour. To use the keyboard, focus the chart with `Tab`, step through samples with the arrow keys and jump to the first or last with `Home` or `End`. Live samples fill in between Proxmox archive updates.

Most views, guest details and running task logs refresh every second, the backup list every minute and settings when opened or refreshed manually. **Refresh** requests fresh data. Each request waits for the previous one. Hiding the window in the tray pauses page and dialog updates. Reopening it refreshes both. After a disconnect, the app retries until normal polling can resume.

In the guest, backup and task lists, `Ctrl+F` focuses the search field and `Esc` clears it.

- In **VMs and containers**, search by name, ID or tag, filter by status or show only pinned guests. Click a heading to sort by name, ID, CPU usage or RAM used.
- In **Backups**, check each guest’s latest available archive and last attempt. Filter for failed attempts and open their logs. Use separate filters for **No archive found** and **Incomplete data**.
- **Task log** shows durations. Search by operation, ID or user and filter by result. If you click a notification while filling out a form, the log opens after you close the dialog.

Open a guest to start it, shut it down gracefully or reboot it. Confirming opens the task log. **Open in Proxmox** launches the default browser. For running QEMU VMs, **Console** opens noVNC in a separate window with your current session and requires `VM.Console` on that VM.

### VMs and containers

[![Virtual machines and containers with their IDs, status and memory usage](docs/screenshots/en/guests.png)](docs/screenshots/en/guests.png)

### Storage

[![Storage types, availability and space used](docs/screenshots/en/storage.png)](docs/screenshots/en/storage.png)

### Task log

[![Node tasks with their start times, users and results](docs/screenshots/en/tasks.png)](docs/screenshots/en/tasks.png)

## LXC container details

In **VMs and containers**, choose **Containers** and open an LXC container. The **Overview** tab shows its resource usage and notes. Choose **Edit** to update or clear the notes in Proxmox. The **Network** tab shows the network configuration and the current IP addresses of a running container.

| Overview | Network |
| --- | --- |
| [![LXC overview with notes, resource usage and system details](docs/screenshots/en/lxc-overview.png)](docs/screenshots/en/lxc-overview.png) | [![LXC network interfaces, IP addresses and network settings](docs/screenshots/en/lxc-network.png)](docs/screenshots/en/lxc-network.png) |

**Configuration** lists the LXC settings and metrics your account can access. **Console** opens a terminal for a running container in a separate PVE Desk window using your current Proxmox session.

To create a container, choose **Create container**. Select an OS template and storage, then enter a hostname, allocate resources and configure networking. PVE Desk suggests an available ID and creates an unprivileged LXC container. Select **Start after creation** to boot it immediately. The task log shows progress and the result. If the node has no OS templates, the form offers to download one from the Proxmox catalog.

## Settings

[![Notifications for minimized windows in the connection settings](docs/screenshots/en/notification-settings.png)](docs/screenshots/en/notification-settings.png)

When you add a server with a self-signed certificate, PVE Desk displays its SHA-256 fingerprint. Compare it with the fingerprint on the node before confirming. The app saves a fingerprint for each address and checks it before sending credentials. After a certificate change, choose **Add server** on the sign-in screen, enter the same address and verify the new fingerprint.

PVE Desk uses your password to sign in. To restore the session, it stores an encrypted session ticket for the selected server in the app profile for your Windows account. Signing out at the bottom left removes the ticket and returns you to the sign-in screen. At the top of that screen you can select a saved server or add another.

Use **Settings** to change the interface language, manage servers and choose what happens when you close the window.

- Add a server by entering its address and choosing **Save**. It will be available the next time you sign in. Your current session stays active.
- Switch servers with **Connect**. PVE Desk ends the current session and opens the sign-in form for the selected server.
- Edit an address and verify its certificate, or remove a saved server from this computer. Editing or removing the server you are connected to takes you back to sign-in. If the old address is unreachable, choose **Settings** in the server list on the sign-in screen.
- Choose what happens when you close the window. By default, PVE Desk asks whether to minimize to the system tray or quit. Click the tray icon to restore the window or use its menu to quit.
- While the window is minimized or in the tray, Windows can notify you when a power action, container creation or template download started in PVE Desk finishes. By default, you receive errors. Click the notification to open that task’s log, or change **Task notifications when minimized** to include successes or turn notifications off.

## 💖 Support the developer

If PVE Desk has been useful to you, you can send me a tip as a thank-you.

[CloudTips](https://pay.cloudtips.ru/p/894f4248) (card)

## Build from source

[Contribution guide](CONTRIBUTING.md)

For a task-to-file map and development commands in Russian, see [AGENTS.md](AGENTS.md).

On Windows, install Node.js 24 and npm. Run these commands from the project root.

```powershell
npm ci
npm start
```

Run `npm run dist` to create the Windows installer and portable ZIP in `dist/` and the unpacked app in `dist/win-unpacked`. The first launch from source and the first build need an internet connection to download Electron and the packaging tools.

## License

PVE Desk source code is distributed under the [MIT License](LICENSE). Electron, Lucide, Inter and morphdom are distributed under their respective licenses. PVE Desk is developed independently of the Proxmox team.

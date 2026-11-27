# PVE Desk

**English** · [Русский](Language/README.ru.md) · [Deutsch](Language/README.de.md) · [Español](Language/README.es.md) · [简体中文](Language/README.zh-CN.md)

PVE Desk is an independent Windows x64 desktop client for Proxmox VE. You can monitor node load, manage virtual machines and create LXC containers from one window. The interface is available in English, Russian, German, Spanish and Simplified Chinese.

[![Demo node overview with CPU and memory usage, storage and guests](docs/screenshots/overview.png)](docs/screenshots/README.md)

[View all 24 screenshots](docs/screenshots/README.md). Server addresses, accounts, metrics and logs in the gallery are fictional.

## Installation

1. Download the Windows installer (`PVE-Desk-Setup-<version>-x64.exe`) or the portable ZIP (`PVE-Desk-Portable-<version>-x64.zip`) and `SHA256SUMS.txt` from the [latest release](https://github.com/Dosash/pve-desk/releases/latest).
2. To verify the download, run `Get-FileHash .\PVE-Desk-Setup-1.1.0-x64.exe -Algorithm SHA256` in PowerShell, using the name of the file you downloaded. Compare the result with the entry in `SHA256SUMS.txt`. The version 1.1.0 installer is unsigned.
3. Choose your language in the installer. For the portable version, extract the entire ZIP to a writable folder, run `PVE Desk.exe`, and choose a language on first launch. The portable version keeps its profile in the adjacent `data/` folder. On first launch, enter the hostname or IP address of your Proxmox VE node. The default port is 8006. You can also specify a port or enter a full HTTPS URL.
4. Sign in with your Proxmox account. If you omit the authentication realm, PVE Desk appends `@pam`. For accounts that require a second factor, use the Proxmox web interface.

[![Five language choices on the portable app’s first launch](docs/screenshots/en/portable-language.png)](docs/screenshots/en/portable-language.png)

## Node and guest overview

The overview shows node metrics, CPU and memory usage over the past hour, storage usage and the first five guests. The app polls the current view, open guest details and the log of a running task once per second. Each request waits for the previous one to finish. Live samples extend the chart between updates from the Proxmox archive. If the connection drops, the app retries and resumes its usual polling interval once the node is reachable.

Open **VMs and containers** («VM и контейнеры») to see all guests. Search by name or ID, then open a guest to start it, shut it down gracefully or reboot it. After you confirm an action, its task log opens. **Open in Proxmox** («Открыть в Proxmox») opens the guest in your default browser.

### VMs and containers

[![Virtual machines and containers with their IDs, status and memory usage](docs/screenshots/guests.png)](docs/screenshots/guests.png)

### Storage

[![Storage types, availability and space used](docs/screenshots/storage.png)](docs/screenshots/storage.png)

### Task log

[![Node tasks with their start times, users and results](docs/screenshots/tasks.png)](docs/screenshots/tasks.png)

## LXC container details

In **VMs and containers**, choose **Containers** («Контейнеры») and open an LXC container. The **Overview** tab shows its resource usage and notes. Choose **Edit** («Редактировать») to update or clear the notes in Proxmox. The **Network** tab shows the network configuration and the current IP addresses of a running container.

| Overview («Обзор») | Network («Сеть») |
| --- | --- |
| [![LXC overview with notes, resource usage and system details](docs/screenshots/lxc-overview.png)](docs/screenshots/lxc-overview.png) | [![LXC network interfaces, IP addresses and network settings](docs/screenshots/lxc-network.png)](docs/screenshots/lxc-network.png) |

**Configuration** («Конфигурация») lists the LXC settings and metrics your account can access. **Console** («Консоль») opens a terminal for a running container in a separate PVE Desk window using your current Proxmox session.

To create a container, choose **Create container** («Создать контейнер»). Select an OS template and storage, then enter a hostname, allocate resources and configure networking. PVE Desk suggests an available ID and creates an unprivileged LXC container. Select **Start after creation** («Запустить после создания») to boot it immediately. The task log shows progress and the result. If the node has no OS templates, the form offers to download one from the Proxmox catalog.

## Settings

[![Settings with the interface language selector, saved servers and current session](docs/screenshots/en/settings.png)](docs/screenshots/en/settings.png)

When you add a server with a self-signed certificate, PVE Desk displays its SHA-256 fingerprint. Compare it with the fingerprint on the node before confirming. The app saves a fingerprint for each address and checks it before sending credentials. After a certificate change, choose **Add server** («Добавить сервер») on the sign-in screen, enter the same address and verify the new fingerprint.

PVE Desk uses your password to sign in. To restore the session, it stores an encrypted session ticket for the selected server in the app profile for your Windows account. Signing out at the bottom left removes the ticket and returns you to the sign-in screen. At the top of that screen you can select a saved server or add another.

Use **Settings** («Настройки») to change the interface language, manage servers and choose what happens when you close the window.

- Add a server by entering its address and choosing **Save** («Сохранить»). It will be available the next time you sign in. Your current session stays active.
- Switch servers with **Connect** («Подключиться»). PVE Desk ends the current session and opens the sign-in form for the selected server.
- Edit an address and verify its certificate, or remove a saved server from this computer. Editing or removing the server you are connected to takes you back to sign-in. If the old address is unreachable, choose **Settings** («Настройки») in the server list on the sign-in screen.
- Choose what happens when you close the window. By default, PVE Desk asks whether to minimize to the system tray or quit. Click the tray icon to restore the window or use its menu to quit.

## Build from source

On Windows, install Node.js 24 and npm. Run these commands from the project root.

```powershell
npm ci
npm start
```

Run `npm run dist` to create the Windows installer and portable ZIP in `dist/` and the unpacked app in `dist/win-unpacked`. The first launch from source and the first build need an internet connection to download Electron and the packaging tools.

## License

PVE Desk source code is distributed under the [MIT License](LICENSE). Electron, Lucide, Inter and morphdom are distributed under their respective licenses. PVE Desk is developed independently of the Proxmox team.

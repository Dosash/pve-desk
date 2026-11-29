# PVE Desk 1.7.0 screenshot gallery

**English** · [Русский](../../Language/GALLERY.ru.md) · [Deutsch](../../Language/GALLERY.de.md) · [Español](../../Language/GALLERY.es.md) · [简体中文](../../Language/GALLERY.zh-CN.md)

[Project README](../../README.md)

All 32 screenshots use fictional data. The first six show PVE Desk 1.7.0 on a local test server. Open an image to see it at full size.

## Pinned guests on the node overview

The stars beside dns-lab and files-lab keep these two guests on the overview.

[![Pinned guests on the node overview](en/pinned-guests.png)](en/pinned-guests.png)

## Backups on the selected node

The last archive for files-lab is still available after a newer backup failed. The banner identifies the storage the account cannot read.

[![Backups on the selected node](en/backups.png)](en/backups.png)

## Opening a VM console

| Console button on running VM 105 | Simulated guest display in the separate VM console window |
| --- | --- |
| [![Console button on running VM 105](en/vm-console-action.png)](en/vm-console-action.png) | [![Simulated guest display in the separate VM console window](en/vm-console.png)](en/vm-console.png) |

## Task notifications

> **Operation failed**
>
> Reboot · VM 105<br>
> Node pve-lab-01

| Report errors while the window is minimized | Log opened from the failed VM reboot notification |
| --- | --- |
| [![Report errors while the window is minimized](en/notification-settings.png)](en/notification-settings.png) | [![Log opened from the failed VM reboot notification](en/notification-log.png)](en/notification-log.png) |

## Backup results in 1.2.0

| Successful backup of a demo VM | Failed attempt with the previous archive still available |
| --- | --- |
| [![Successful backup of a demo VM](vm-backup-success.png)](vm-backup-success.png) | [![Failed attempt with the previous archive still available](vm-backup-error.png)](vm-backup-error.png) |

## Screens from 1.1.0

### First launch and sign-in

Choose the interface language when the portable app starts for the first time.

[![Five language choices on the portable app’s first launch](en/portable-language.png)](en/portable-language.png)

| Adding the first server | Sign in to a saved server |
| --- | --- |
| [![Entering a server address on first launch](en/first-run.png)](en/first-run.png) | [![Sign-in form with a demo account](en/login.png)](en/login.png) |

### Node overview

[![Node overview with an hour of CPU and memory usage, storage and guests](en/overview.png)](en/overview.png)

### VMs and containers

[![List of virtual machines and containers](en/guests.png)](en/guests.png)

| Virtual machines only | Containers only |
| --- | --- |
| [![Guest list filtered to virtual machines](en/filter-qemu.png)](en/filter-qemu.png) | [![Guest list filtered to containers](en/filter-lxc.png)](en/filter-lxc.png) |
| **VM details** | **Reboot confirmation** |
| [![Resource usage and uptime for a virtual machine](en/vm-detail.png)](en/vm-detail.png) | [![Confirmation dialog before rebooting a virtual machine](en/vm-power.png)](en/vm-power.png) |

#### LXC container details

| Resources and system information | Network interfaces and addresses |
| --- | --- |
| [![LXC overview with notes and resource usage](en/lxc-overview.png)](en/lxc-overview.png) | [![Container interfaces, IP addresses and network settings](en/lxc-network.png)](en/lxc-network.png) |
| **LXC configuration** | **Proxmox metrics** |
| [![Configuration parameters for the container](en/lxc-config.png)](en/lxc-config.png) | [![Metrics reported by Proxmox for the container](en/lxc-metrics.png)](en/lxc-metrics.png) |
| **Edit notes** | **Web console with sample output** |
| [![Container notes editor](en/lxc-note.png)](en/lxc-note.png) | [![Simulated output in the container terminal](en/lxc-terminal.png)](en/lxc-terminal.png) |

#### Create a container

| New container settings | Download an OS template |
| --- | --- |
| [![Form for creating a container from a template](en/lxc-create.png)](en/lxc-create.png) | [![OS template catalog](en/lxc-templates.png)](en/lxc-templates.png) |

### Storage

[![Storage types, availability and space used](en/storage.png)](en/storage.png)

### Task log

| Tasks on the node | Selected task log |
| --- | --- |
| [![Node tasks with start times and results](en/tasks.png)](en/tasks.png) | [![Log output from starting a container](en/task-detail.png)](en/task-detail.png) |

### Settings

[![Settings with the interface language selector, saved servers and current session](en/settings.png)](en/settings.png)

| Add a server | Change a server address |
| --- | --- |
| [![Address field for a new server](en/connection-add.png)](en/connection-add.png) | [![Editing a saved server address](en/connection-edit.png)](en/connection-edit.png) |

[![Managing saved servers before signing in](en/server-manager.png)](en/server-manager.png)

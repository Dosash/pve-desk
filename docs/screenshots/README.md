# PVE Desk 1.1.0 screenshot gallery

**English** · [Русский](../../Language/GALLERY.ru.md) · [Deutsch](../../Language/GALLERY.de.md) · [Español](../../Language/GALLERY.es.md) · [简体中文](../../Language/GALLERY.zh-CN.md)

[Project README](../../README.md)

All 24 screenshots use fictional data. The node `demo-node-01`, the account `demo@pve`, the addresses, certificate fingerprint, metrics and log entries were created for this gallery. The web console shows simulated output. Click any screenshot to see it at full size.

## First launch and sign-in

Choose the interface language when the portable app starts for the first time.

[![Five language choices on the portable app’s first launch](en/portable-language.png)](en/portable-language.png)

| Adding the first server | Sign in to a saved server |
| --- | --- |
| [![Entering a server address on first launch](en/first-run.png)](en/first-run.png) | [![Sign-in form with a demo account](en/login.png)](en/login.png) |

## Node overview

[![Node overview with an hour of CPU and memory usage, storage and guests](en/overview.png)](en/overview.png)

## VMs and containers

[![List of virtual machines and containers](en/guests.png)](en/guests.png)

| Virtual machines only | Containers only |
| --- | --- |
| [![Guest list filtered to virtual machines](en/filter-qemu.png)](en/filter-qemu.png) | [![Guest list filtered to containers](en/filter-lxc.png)](en/filter-lxc.png) |
| **VM details** | **Reboot confirmation** |
| [![Resource usage and uptime for a virtual machine](en/vm-detail.png)](en/vm-detail.png) | [![Confirmation dialog before rebooting a virtual machine](en/vm-power.png)](en/vm-power.png) |

### LXC container details

| Resources and system information | Network interfaces and addresses |
| --- | --- |
| [![LXC overview with notes and resource usage](en/lxc-overview.png)](en/lxc-overview.png) | [![Container interfaces, IP addresses and network settings](en/lxc-network.png)](en/lxc-network.png) |
| **LXC configuration** | **Proxmox metrics** |
| [![Configuration parameters for the container](en/lxc-config.png)](en/lxc-config.png) | [![Metrics reported by Proxmox for the container](en/lxc-metrics.png)](en/lxc-metrics.png) |
| **Edit notes** | **Web console with sample output** |
| [![Container notes editor](en/lxc-note.png)](en/lxc-note.png) | [![Simulated output in the container terminal](en/lxc-terminal.png)](en/lxc-terminal.png) |

### Create a container

| New container settings | Download an OS template |
| --- | --- |
| [![Form for creating a container from a template](en/lxc-create.png)](en/lxc-create.png) | [![OS template catalog](en/lxc-templates.png)](en/lxc-templates.png) |

## Storage

[![Storage types, availability and space used](en/storage.png)](en/storage.png)

## Task log

| Tasks on the node | Selected task log |
| --- | --- |
| [![Node tasks with start times and results](en/tasks.png)](en/tasks.png) | [![Log output from starting a container](en/task-detail.png)](en/task-detail.png) |

## Settings

[![Settings with the interface language selector, saved servers and current session](en/settings.png)](en/settings.png)

| Add a server | Change a server address |
| --- | --- |
| [![Address field for a new server](en/connection-add.png)](en/connection-add.png) | [![Editing a saved server address](en/connection-edit.png)](en/connection-edit.png) |

[![Managing saved servers before signing in](en/server-manager.png)](en/server-manager.png)

# PVE Desk 1.0.9 screenshot gallery

**English** · [Русский](../../Language/GALLERY.ru.md) · [Deutsch](../../Language/GALLERY.de.md) · [Español](../../Language/GALLERY.es.md) · [简体中文](../../Language/GALLERY.zh-CN.md)

[Project README](../../README.md)

All 23 screenshots use fictional data. The node `demo-node-01`, the account `demo@pve`, the addresses, certificate fingerprint, metrics and log entries were created for this gallery. The web console shows simulated output. Click any screenshot to see it at full size.

## Node overview

[![Node overview with an hour of CPU and memory usage, storage and guests](overview.png)](overview.png)

## VMs and containers

[![List of virtual machines and containers](guests.png)](guests.png)

| Virtual machines only | Containers only |
| --- | --- |
| [![Guest list filtered to virtual machines](filter-qemu.png)](filter-qemu.png) | [![Guest list filtered to containers](filter-lxc.png)](filter-lxc.png) |
| **VM details** | **Reboot confirmation** |
| [![Resource usage and uptime for a virtual machine](vm-detail.png)](vm-detail.png) | [![Confirmation dialog before rebooting a virtual machine](vm-power.png)](vm-power.png) |

### LXC container details

| Resources and system information | Network interfaces and addresses |
| --- | --- |
| [![LXC overview with notes and resource usage](lxc-overview.png)](lxc-overview.png) | [![Container interfaces, IP addresses and network settings](lxc-network.png)](lxc-network.png) |
| **LXC configuration** | **Proxmox metrics** |
| [![Configuration parameters for the container](lxc-config.png)](lxc-config.png) | [![Metrics reported by Proxmox for the container](lxc-metrics.png)](lxc-metrics.png) |
| **Edit notes** | **Web console with sample output** |
| [![Container notes editor](lxc-note.png)](lxc-note.png) | [![Simulated output in the container terminal](lxc-terminal.png)](lxc-terminal.png) |

### Create a container

| New container settings | Download an OS template |
| --- | --- |
| [![Form for creating a container from a template](lxc-create.png)](lxc-create.png) | [![OS template catalog](lxc-templates.png)](lxc-templates.png) |

## Storage

[![Storage types, availability and space used](storage.png)](storage.png)

## Task log

| Tasks on the node | Selected task log |
| --- | --- |
| [![Node tasks with start times and results](tasks.png)](tasks.png) | [![Log output from starting a container](task-detail.png)](task-detail.png) |

## Connections

[![Saved servers and current connection settings](connections.png)](connections.png)

| Add a server | Change a server address |
| --- | --- |
| [![Address field for a new server](connection-add.png)](connection-add.png) | [![Editing a saved server address](connection-edit.png)](connection-edit.png) |

### First launch and sign-in

| First launch | Sign in to a saved server |
| --- | --- |
| [![Entering a server address on first launch](first-run.png)](first-run.png) | [![Sign-in form with a demo account](login.png)](login.png) |

[![Managing saved servers before signing in](server-manager.png)](server-manager.png)

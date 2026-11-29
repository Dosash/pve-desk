# PVE Desk 1.7.0 截图集

[English](../docs/screenshots/README.md) · [Русский](GALLERY.ru.md) · [Deutsch](GALLERY.de.md) · [Español](GALLERY.es.md) · **简体中文**

[项目说明](README.zh-CN.md)

本图集共 32 张截图，均使用虚构数据。前六张展示 PVE Desk 1.7.0 连接本地测试服务器时的界面。点击图片可查看原图。

## 节点概览中固定的客户机

dns-lab 和 files-lab 旁边的星标表示这两台客户机已固定在概览页。

[![节点概览中固定的客户机](../docs/screenshots/zh-CN/pinned-guests.png)](../docs/screenshots/zh-CN/pinned-guests.png)

## 所选节点的备份

files-lab 最近一次备份失败，但上一次成功创建的归档仍然可用。页面顶部的提示指出了当前账号无法访问的存储。

[![所选节点的备份](../docs/screenshots/zh-CN/backups.png)](../docs/screenshots/zh-CN/backups.png)

## 打开虚拟机控制台

| 运行中的虚拟机 105 详情页上的控制台按钮 | 独立虚拟机控制台窗口中模拟的客户机输出 |
| --- | --- |
| [![运行中的虚拟机 105 详情页上的控制台按钮](../docs/screenshots/zh-CN/vm-console-action.png)](../docs/screenshots/zh-CN/vm-console-action.png) | [![独立虚拟机控制台窗口中模拟的客户机输出](../docs/screenshots/en/vm-console.png)](../docs/screenshots/en/vm-console.png) |

## 任务通知

> **操作失败**
>
> 重启 · VM 105<br>
> 节点 pve-lab-01

| 窗口最小化时仅接收错误通知 | 从虚拟机重启失败的通知打开的任务日志 |
| --- | --- |
| [![窗口最小化时仅接收错误通知](../docs/screenshots/zh-CN/notification-settings.png)](../docs/screenshots/zh-CN/notification-settings.png) | [![从虚拟机重启失败的通知打开的任务日志](../docs/screenshots/zh-CN/notification-log.png)](../docs/screenshots/zh-CN/notification-log.png) |

## 1.2.0 版的备份结果

| 测试虚拟机备份成功 | 本次备份失败，但上次的归档仍然可用 |
| --- | --- |
| [![测试虚拟机备份成功](../docs/screenshots/vm-backup-success.png)](../docs/screenshots/vm-backup-success.png) | [![本次备份失败，但上次的归档仍然可用](../docs/screenshots/vm-backup-error.png)](../docs/screenshots/vm-backup-error.png) |

## 1.1.0 版界面

### 首次启动与登录

首次启动便携版时，请选择界面语言。

[![便携版首次启动时显示五种界面语言](../docs/screenshots/zh-CN/portable-language.png)](../docs/screenshots/zh-CN/portable-language.png)

| 添加首台服务器 | 登录已保存的服务器 |
| --- | --- |
| [![首次启动时输入服务器地址](../docs/screenshots/zh-CN/first-run.png)](../docs/screenshots/zh-CN/first-run.png) | [![使用演示账号的登录表单](../docs/screenshots/zh-CN/login.png)](../docs/screenshots/zh-CN/login.png) |

### 节点概览

[![节点概览，显示过去一小时的 CPU 和内存使用率、存储和来宾列表](../docs/screenshots/zh-CN/overview.png)](../docs/screenshots/zh-CN/overview.png)

### 虚拟机与容器

[![虚拟机和容器列表](../docs/screenshots/zh-CN/guests.png)](../docs/screenshots/zh-CN/guests.png)

| 仅显示虚拟机 | 仅显示容器 |
| --- | --- |
| [![按虚拟机筛选的来宾列表](../docs/screenshots/zh-CN/filter-qemu.png)](../docs/screenshots/zh-CN/filter-qemu.png) | [![按容器筛选的来宾列表](../docs/screenshots/zh-CN/filter-lxc.png)](../docs/screenshots/zh-CN/filter-lxc.png) |
| **虚拟机详情** | **确认重启** |
| [![虚拟机的资源使用情况和运行时间](../docs/screenshots/zh-CN/vm-detail.png)](../docs/screenshots/zh-CN/vm-detail.png) | [![重启虚拟机前的确认对话框](../docs/screenshots/zh-CN/vm-power.png)](../docs/screenshots/zh-CN/vm-power.png) |

#### LXC 容器详情

| 资源与系统信息 | 网络接口与地址 |
| --- | --- |
| [![容器概览，显示备注和资源使用情况](../docs/screenshots/zh-CN/lxc-overview.png)](../docs/screenshots/zh-CN/lxc-overview.png) | [![容器的网络接口、IP 地址和网络设置](../docs/screenshots/zh-CN/lxc-network.png)](../docs/screenshots/zh-CN/lxc-network.png) |
| **LXC 配置** | **Proxmox 指标** |
| [![容器的 LXC 配置参数](../docs/screenshots/zh-CN/lxc-config.png)](../docs/screenshots/zh-CN/lxc-config.png) | [![Proxmox 报告的容器指标](../docs/screenshots/zh-CN/lxc-metrics.png)](../docs/screenshots/zh-CN/lxc-metrics.png) |
| **编辑备注** | **网页控制台示例输出** |
| [![容器备注编辑器](../docs/screenshots/zh-CN/lxc-note.png)](../docs/screenshots/zh-CN/lxc-note.png) | [![容器终端中的模拟输出](../docs/screenshots/zh-CN/lxc-terminal.png)](../docs/screenshots/zh-CN/lxc-terminal.png) |

#### 创建容器

| 新容器设置 | 下载操作系统模板 |
| --- | --- |
| [![从模板创建容器的表单](../docs/screenshots/zh-CN/lxc-create.png)](../docs/screenshots/zh-CN/lxc-create.png) | [![操作系统模板目录](../docs/screenshots/zh-CN/lxc-templates.png)](../docs/screenshots/zh-CN/lxc-templates.png) |

### 存储

[![存储类型、可用状态和空间占用情况](../docs/screenshots/zh-CN/storage.png)](../docs/screenshots/zh-CN/storage.png)

### 任务日志

| 节点上的任务 | 所选任务的日志 |
| --- | --- |
| [![节点任务列表，显示开始时间和结果](../docs/screenshots/zh-CN/tasks.png)](../docs/screenshots/zh-CN/tasks.png) | [![启动容器时的日志输出](../docs/screenshots/zh-CN/task-detail.png)](../docs/screenshots/zh-CN/task-detail.png) |

### 设置

[![设置页显示界面语言、已保存的服务器和当前会话](../docs/screenshots/zh-CN/settings.png)](../docs/screenshots/zh-CN/settings.png)

| 添加服务器 | 更改服务器地址 |
| --- | --- |
| [![新服务器的地址输入框](../docs/screenshots/zh-CN/connection-add.png)](../docs/screenshots/zh-CN/connection-add.png) | [![修改已保存服务器的地址](../docs/screenshots/zh-CN/connection-edit.png)](../docs/screenshots/zh-CN/connection-edit.png) |

[![登录前管理已保存的服务器](../docs/screenshots/zh-CN/server-manager.png)](../docs/screenshots/zh-CN/server-manager.png)

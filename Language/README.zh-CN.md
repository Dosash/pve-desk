# PVE Desk

[English](../README.md) · [Русский](README.ru.md) · [Deutsch](README.de.md) · [Español](README.es.md) · **简体中文**

PVE Desk 是一款独立开发的 Proxmox VE 桌面客户端，适用于 Windows x64。你可以在同一个窗口中监控节点负载、管理虚拟机和创建 LXC 容器。应用界面支持简体中文、英语、俄语、德语和西班牙语。

[![演示节点概览，显示 CPU 和内存使用率、存储空间以及虚拟机和容器](../docs/screenshots/zh-CN/overview.png)](GALLERY.zh-CN.md)

[查看全部 24 张截图](GALLERY.zh-CN.md)。图中的服务器地址、账号、性能指标和任务日志均为虚构的演示数据。

## 安装

1. 从[最新发布页](https://github.com/Dosash/pve-desk/releases/latest)下载  Windows 安装程序（`PVE-Desk-Setup-<版本号>-x64.exe`）或便携版压缩包（`PVE-Desk-Portable-<版本号>-x64.zip`）和校验文件 `SHA256SUMS.txt`。
2. 如需校验下载文件，在 PowerShell 中运行 `Get-FileHash .\PVE-Desk-Setup-1.7.0-x64.exe -Algorithm SHA256`，将文件名换成实际下载的名称。将输出结果与 `SHA256SUMS.txt` 中对应的值进行比较。1.7.0 版安装程序没有数字签名。
3. 安装时可选择语言。如需使用便携版，请将整个 ZIP 解压到可写文件夹，打开 `PVE Desk.exe`，然后在首次启动时选择语言。便携版将用户配置保存在应用旁的 `data/` 文件夹中。首次打开应用时，输入 Proxmox VE 节点的主机名或 IP 地址，默认端口为 8006。也可以指定端口，或输入完整的 HTTPS URL。
4. 使用 Proxmox 账号登录。如果用户名中没有指定认证域，PVE Desk 会自动补上 `@pam`。如果账号使用 TOTP，请在输入密码后按提示输入身份验证器应用中的当前验证码。其他类型的第二因素请使用 Proxmox 网页界面。

[![便携版首次启动时显示五种界面语言](../docs/screenshots/zh-CN/portable-language.png)](../docs/screenshots/zh-CN/portable-language.png)

## 节点与来宾概览

概览页显示节点指标、过去一小时的 CPU 和内存使用率、存储使用情况和已固定的来宾。点击虚拟机或容器名称旁的星标即可将其固定到概览页。当前节点没有固定的来宾时，概览页会显示前五个来宾。在集群中，可通过窗口顶部的节点选择器切换节点并保留当前视图。大多数页面、已打开的来宾详情和正在运行的任务日志每秒刷新一次。**备份**页面每分钟刷新一次，也可点击**刷新**立即更新。设置页面在打开或手动刷新时更新。将窗口隐藏到系统托盘后，页面和已打开的对话框会暂停轮询，重新打开窗口后会立即刷新。每次请求都会等待上一次请求完成。在 Proxmox 更新历史数据的间隙，图表会补入最新的采样值。如果连接中断，客户端会自动重试，并在节点恢复连接后回到正常的轮询频率。

打开**虚拟机和容器**可查看全部来宾。按名称或 ID 搜索并打开来宾详情，就可以启动、正常关机或重启。确认后，应用会打开该操作的任务日志。点击**在 Proxmox 中打开**可在默认浏览器中查看该来宾。

在**备份**页面，可查看当前节点上每台虚拟机和每个 LXC 容器最新的可用备份及上次备份尝试的结果。表格会标出无法访问的存储，并提供可用的任务日志链接。在运行中的 QEMU 虚拟机详情页，点击**控制台**可用当前会话在独立窗口打开 noVNC 图形控制台。账户需要拥有该虚拟机的 `VM.Console` 权限。

### 虚拟机与容器

[![虚拟机和容器列表，包含 ID、运行状态和内存使用量](../docs/screenshots/zh-CN/guests.png)](../docs/screenshots/zh-CN/guests.png)

### 存储

[![各存储的类型、可用状态和已用空间](../docs/screenshots/zh-CN/storage.png)](../docs/screenshots/zh-CN/storage.png)

### 任务日志

[![节点上的任务及其开始时间、执行用户和结果](../docs/screenshots/zh-CN/tasks.png)](../docs/screenshots/zh-CN/tasks.png)

## LXC 容器详情

在**虚拟机和容器**中选择**容器**，然后打开一个 LXC 容器。**概览**选项卡显示容器的资源使用情况和备注。点击**编辑**可修改或清除 Proxmox 中的备注。**网络**选项卡显示网络配置，以及容器运行时的实际 IP 地址。

| 概览 | 网络 |
| --- | --- |
| [![LXC 容器的备注、资源使用情况和系统信息](../docs/screenshots/zh-CN/lxc-overview.png)](../docs/screenshots/zh-CN/lxc-overview.png) | [![LXC 容器的网络接口、IP 地址和网络设置](../docs/screenshots/zh-CN/lxc-network.png)](../docs/screenshots/zh-CN/lxc-network.png) |

**配置**列出当前账号有权查看的 LXC 参数和指标。点击**控制台**会使用当前 Proxmox 会话，在单独的 PVE Desk 窗口中打开运行中容器的终端。

要创建容器，请点击**创建容器**。选择操作系统模板和存储，输入主机名并配置资源和网络。PVE Desk 会建议一个可用 ID，并创建非特权 LXC 容器。勾选**创建后启动**可立即启动容器。任务日志会显示进度和结果。如果节点上还没有模板，可以直接在表单中从 Proxmox 模板目录下载。

## 设置

[![设置页显示界面语言、已保存的服务器和当前会话](../docs/screenshots/zh-CN/settings.png)](../docs/screenshots/zh-CN/settings.png)

添加使用自签名证书的服务器时，PVE Desk 会显示证书的 SHA-256 指纹。确认前请与节点上的证书指纹核对。客户端会为每个地址单独保存指纹，并在发送凭据前进行验证。更换证书后，请在登录页选择**添加服务器**，输入原地址并核对新指纹。

密码用于登录。为恢复会话，客户端会将所选服务器的加密会话票据保存在当前 Windows 用户的应用配置目录中。点击左下角的退出登录按钮会删除票据并返回登录页。在登录页顶部可以选择已保存的服务器，也可以添加其他服务器。

在**设置**页面可以更改界面语言、管理服务器，也可以设置关闭窗口时的行为。

- 要添加服务器，请输入地址并点击**保存**。新服务器将在下次登录时可供选择，当前会话会保持连接。
- 要切换到另一台已保存的服务器，请点击**连接**。应用会结束当前会话，并打开所选服务器的登录表单。
- 你可以修改服务器地址并验证证书，也可以从本机移除已保存的服务器。修改或移除当前连接的服务器会返回登录页。如果旧地址已无法访问，请在登录页的服务器列表中选择**设置**。
- 默认情况下，关闭窗口时应用会询问是最小化到系统托盘还是退出。你可以在此设置固定操作。点击托盘图标可恢复窗口，通过图标菜单可完全退出应用。
- 窗口最小化或隐藏到托盘时，如果在 PVE Desk 中启动的电源操作、容器创建或模板下载任务失败，Windows 会发送通知。点击通知可打开该任务的日志。可在设置中同时接收成功通知，也可关闭通知。

## 💖 支持开发者

如果 PVE Desk 帮到了你，欢迎给我打赏。感谢你的支持！

[CloudTips](https://pay.cloudtips.ru/p/894f4248)（银行卡）

## 从源码构建

在 Windows 上安装 Node.js 24 和 npm，然后在项目根目录运行以下命令。

```powershell
npm ci
npm start
```

运行 `npm run dist` 可在 `dist/` 中生成安装程序和便携版 ZIP，在 `dist/win-unpacked` 中生成解包后的应用。首次从源码启动和首次构建均需要联网下载 Electron 和打包工具。

## 许可证

PVE Desk 的源码采用 [MIT 许可证](../LICENSE)。Electron、Lucide、Inter 和 morphdom 各自遵循相应的许可证。PVE Desk 由独立于 Proxmox 团队的开发者维护。

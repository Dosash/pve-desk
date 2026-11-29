# Contributing to PVE Desk

Describe the problem in a [bug report or feature request](https://github.com/Dosash/pve-desk/issues/new/choose). For a security concern, use the private channel in [SECURITY.md](SECURITY.md).

1. Create a branch from `main`. On Windows, use Node.js 24 and the npm version in [package.json](package.json). Install dependencies with `npm ci`.
2. Make a focused change and cover the affected behavior. Use synthetic Proxmox responses and fictional account, node and guest names in tests and screenshots.
3. Run `npm run check` and `npm test`. For packaging changes, run `npm run dist` and exercise the affected behavior in the packaged app.
4. Open a pull request against `main`. Explain the user-visible change, link the issue if available, and include the checks you ran. The [development map](AGENTS.md) lists entry points and test commands.

## Release history

Read the [versioned notes](releases/) and [GitHub Releases](https://github.com/Dosash/pve-desk/releases) for changes, dates, downloads and checksums. The release workflow uses `releases/v<version>.md` when present and requests generated GitHub release notes otherwise.

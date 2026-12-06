# Patches for the M3E desktop (not upstream)

This branch carries a small set of local patches on top of **rmnvgr/nightthemeswitcher-gnome-shell-extension** `v86 (04d2aaa)`. It is a fork kept for people who want
the same behaviour; it is **not** a contribution and not a replacement for the original project: install the original
from extensions.gnome.org or its own releases unless you want these changes. Credit and licence stay with the upstream authors.

Why a fork and not a pull request: the project forbids contributions made with generative AI (CONTRIBUTING.md), so nothing was proposed upstream; this is a derivative under the same GPL-3.0-or-later licence.

What the branch adds:

- Timer: one timer armed for the next sunrise or sunset instead of a wake-up every second
- No screen transition for the first time computed when the extension is enabled

This repository was created from a copy of the GitLab history (https://gitlab.com/rmnvgr/nightthemeswitcher-gnome-shell-extension); there is no official GitHub mirror. The author did not ask for this fork and is not responsible for it.

The patches were written with an AI assistant (Claude, Anthropic) and reviewed and tested by their submitter on GNOME Shell 51
(Debian). They were not tested on other setups. Every commit on the branch is one patch; `git log v86 (04d2aaa)..HEAD` lists them.

---

<!--
SPDX-FileCopyrightText: Night Theme Switcher Contributors
SPDX-License-Identifier: CC-BY-SA-4.0
-->

# Night Theme Switcher

![](./res/screenshot.png)

Automatically toggle your desktop’s color scheme between light and dark, switch backgrounds and run custom commands at sunset and sunrise.

## Graphical installation

Visit [the extension page on extensions.gnome.org](https://extensions.gnome.org/extension/2236/night-theme-switcher/) and enable the extension.

## Command line installation

You will need these tools:

- `meson`
- `gettext`
- `glib-compile-schemas`
- `glib-compile-resources`

Clone the repository and enter the directory:

```bash
git clone https://gitlab.com/rmnvgr/nightthemeswitcher-gnome-shell-extension.git && cd nightthemeswitcher-gnome-shell-extension
```

Build and install using `meson`:

```bash
# System-wide installation
meson setup builddir && meson install -C builddir

# User installation
meson setup builddir --prefix=~/.local && meson install -C builddir
```

Restart your GNOME session and enable the extension:

```bash
gnome-extensions enable nightthemeswitcher@romainvigier.fr
```

## Contributing

You're welcome to contribute to the code or the translations! See [CONTRIBUTING.md](./CONTRIBUTING.md).

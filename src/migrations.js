// SPDX-FileCopyrightText: Night Theme Switcher Contributors
// SPDX-License-Identifier: GPL-3.0-or-later

import Gio from "gi://Gio";

/**
 * Migrate the extension from a previous version.
 * @param {ExtensionBase} extension The extension base class.
 */
export function migrate(extension) {
  initializeAccentColorSettings(extension);
}

/**
 * Initialize the accent color settings to the current system accent color.
 * @param {ExtensionBase} extension The extension base class.
 */
function initializeAccentColorSettings(extension) {
  const accentColorSettings = extension.getSettings(`${extension.metadata["settings-schema"]}.accent-color`);
  const interfaceSettings = new Gio.Settings({ schema: "org.gnome.desktop.interface" });

  if (accentColorSettings.get_string("day") === "unset")
    accentColorSettings.set_string("day", interfaceSettings.get_string("accent-color"));

  if (accentColorSettings.get_string("night") === "unset")
    accentColorSettings.set_string("night", interfaceSettings.get_string("accent-color"));
}

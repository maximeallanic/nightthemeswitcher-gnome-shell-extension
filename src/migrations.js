// SPDX-FileCopyrightText: Night Theme Switcher Contributors
// SPDX-License-Identifier: GPL-3.0-or-later

import Gio from "gi://Gio";
import GLib from "gi://GLib";

/**
 * Migrate the extension from a previous version.
 * @param {ExtensionBase} extension The extension base class.
 */
export function migrate(extension) {
  initializeAccentColorSettings(extension);
  migrateCommandsSettings(extension);
  migrateLocationSettings(extension);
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

/**
 * Move the commands from single strings to arrays of strings.
 * @param {ExtensionBase} extension The extension base class.
 */
function migrateCommandsSettings(extension) {
  const commandsSettings = extension.getSettings(`${extension.metadata["settings-schema"]}.commands`);

  const oldSunriseCommand = commandsSettings.get_string("sunrise");
  const oldSunsetCommand = commandsSettings.get_string("sunset");

  if (oldSunriseCommand) {
    commandsSettings.set_strv("sunrise-commands", [oldSunriseCommand]);
    commandsSettings.set_string("sunrise", "");
  }

  if (oldSunsetCommand) {
    commandsSettings.set_strv("sunset-commands", [oldSunsetCommand]);
    commandsSettings.set_string("sunset", "");
  }
}

/**
 * Move the location from the time settings to its own settings.
 * @param {ExtensionBase} extension The extension base class.
 */
function migrateLocationSettings(extension) {
  const timeSettings = extension.getSettings(`${extension.metadata["settings-schema"]}.time`);
  const locationSettings = extension.getSettings(`${extension.metadata["settings-schema"]}.location`);

  const [oldLatitude, oldLongitude] = timeSettings.get_value("location").deepUnpack();

  let reset = false;

  if (oldLatitude !== 91) {
    locationSettings.set_double("latitude", oldLatitude);
    reset = true;
  }

  if (oldLongitude !== 181) {
    locationSettings.set_double("longitude", oldLongitude);
    reset = true;
  }

  if (reset) timeSettings.set_value("location", new GLib.Variant("(dd)", [91, 181]));
}

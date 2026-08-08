// SPDX-FileCopyrightText: Night Theme Switcher Contributors
// SPDX-License-Identifier: GPL-3.0-or-later

import Adw from "gi://Adw";
import Gio from "gi://Gio";
import GObject from "gi://GObject";

export class CommandsPage extends Adw.PreferencesPage {
  static {
    GObject.registerClass(
      {
        GTypeName: "CommandsPage",
        Template: "resource:///org/gnome/Shell/Extensions/nightthemeswitcher/preferences/ui/CommandsPage.ui",
        InternalChildren: ["enabled_switch", "sunrise_commands_editor", "sunset_commands_editor"],
      },
      this,
    );
  }

  constructor({ commandsSettings, ...params } = {}) {
    super(params);

    commandsSettings.bind("enabled", this._enabled_switch, "active", Gio.SettingsBindFlags.DEFAULT);

    this._sunrise_commands_editor.commands = commandsSettings.get_strv("sunrise-commands");
    commandsSettings.connect("changed::sunrise-commands", () => {
      this._sunrise_commands_editor.commands = commandsSettings.get_strv("sunrise-commands");
    });
    this._sunrise_commands_editor.connect("notify::commands", () => {
      commandsSettings.set_strv("sunrise-commands", this._sunrise_commands_editor.commands);
    });

    this._sunset_commands_editor.commands = commandsSettings.get_strv("sunset-commands");
    commandsSettings.connect("changed::sunset-commands", () => {
      this._sunset_commands_editor.commands = commandsSettings.get_strv("sunset-commands");
    });
    this._sunset_commands_editor.connect("notify::commands", () => {
      commandsSettings.set_strv("sunset-commands", this._sunset_commands_editor.commands);
    });
  }
}

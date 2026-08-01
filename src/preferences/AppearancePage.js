// SPDX-FileCopyrightText: Night Theme Switcher Contributors
// SPDX-License-Identifier: GPL-3.0-or-later

import Adw from "gi://Adw";
import Gio from "gi://Gio";
import GObject from "gi://GObject";

export class AppearancePage extends Adw.PreferencesPage {
  static {
    GObject.registerClass(
      {
        GTypeName: "AppearancePage",
        Template: "resource:///org/gnome/Shell/Extensions/nightthemeswitcher/preferences/ui/AppearancePage.ui",
        InternalChildren: ["day_appearance_chooser", "night_appearance_chooser"],
      },
      this,
    );
  }

  constructor({ accentColorSettings, colorSchemeSettings, ...params } = {}) {
    super(params);
    const backgroundSettings = new Gio.Settings({ schema: "org.gnome.desktop.background" });
    const interfaceSettings = new Gio.Settings({ schema: "org.gnome.desktop.interface" });

    if (accentColorSettings.get_string("day") === "unset")
      accentColorSettings.set_string("day", interfaceSettings.get_string("accent-color"));
    if (accentColorSettings.get_string("night") === "unset")
      accentColorSettings.set_string("night", interfaceSettings.get_string("accent-color"));

    accentColorSettings.bind("day", this._day_appearance_chooser, "accent-color", Gio.SettingsBindFlags.DEFAULT);
    accentColorSettings.bind("night", this._night_appearance_chooser, "accent-color", Gio.SettingsBindFlags.DEFAULT);

    colorSchemeSettings.bind("day", this._day_appearance_chooser, "color-scheme", Gio.SettingsBindFlags.DEFAULT);
    colorSchemeSettings.bind("night", this._night_appearance_chooser, "color-scheme", Gio.SettingsBindFlags.DEFAULT);

    backgroundSettings.bind(
      "picture-uri",
      this._day_appearance_chooser,
      "background-uri",
      Gio.SettingsBindFlags.DEFAULT,
    );
    backgroundSettings.bind(
      "picture-uri-dark",
      this._night_appearance_chooser,
      "background-uri",
      Gio.SettingsBindFlags.DEFAULT,
    );
  }
}

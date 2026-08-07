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

  constructor({ accentColorSettings, ...params } = {}) {
    super(params);
    const backgroundSettings = new Gio.Settings({ schema: "org.gnome.desktop.background" });

    accentColorSettings.bind("day", this._day_appearance_chooser, "accent-color", Gio.SettingsBindFlags.DEFAULT);
    accentColorSettings.bind("night", this._night_appearance_chooser, "accent-color", Gio.SettingsBindFlags.DEFAULT);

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

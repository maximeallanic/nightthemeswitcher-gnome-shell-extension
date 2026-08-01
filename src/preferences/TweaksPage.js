// SPDX-FileCopyrightText: Night Theme Switcher Contributors
// SPDX-License-Identifier: GPL-3.0-or-later

import Adw from "gi://Adw";
import Gio from "gi://Gio";
import GObject from "gi://GObject";

export class TweaksPage extends Adw.PreferencesPage {
  static {
    GObject.registerClass(
      {
        GTypeName: "TweaksPage",
        Template: "resource:///org/gnome/Shell/Extensions/nightthemeswitcher/preferences/ui/TweaksPage.ui",
        InternalChildren: [
          "manual_location_switch",
          "latitude_spin",
          "longitude_spin",
          "manual_schedule_switch",
          "keyboard_shortcut_button",
          "schedule_sunrise_time_chooser",
          "schedule_sunset_time_chooser",
          "schedule_offset_spin_button",
          "fullscreen_transition_switch",
        ],
      },
      this,
    );
  }

  constructor({ locationSettings, timeSettings, ...params } = {}) {
    super(params);

    locationSettings.bind("manual-location", this._manual_location_switch, "active", Gio.SettingsBindFlags.DEFAULT);
    locationSettings.bind("latitude", this._latitude_spin, "value", Gio.SettingsBindFlags.DEFAULT);
    locationSettings.bind("longitude", this._longitude_spin, "value", Gio.SettingsBindFlags.DEFAULT);

    // We have to manually force this for AdwSpinRow after binding the value property
    this._latitude_spin.sensitive = this._manual_location_switch.active;
    this._longitude_spin.sensitive = this._manual_location_switch.active;

    timeSettings.bind("manual-schedule", this._manual_schedule_switch, "active", Gio.SettingsBindFlags.DEFAULT);
    timeSettings.bind("sunrise", this._schedule_sunrise_time_chooser, "time", Gio.SettingsBindFlags.DEFAULT);
    timeSettings.bind("sunset", this._schedule_sunset_time_chooser, "time", Gio.SettingsBindFlags.DEFAULT);
    timeSettings.bind("offset", this._schedule_offset_spin_button, "value", Gio.SettingsBindFlags.DEFAULT);
    timeSettings.bind(
      "fullscreen-transition",
      this._fullscreen_transition_switch,
      "active",
      Gio.SettingsBindFlags.DEFAULT,
    );

    timeSettings.connect("changed::nightthemeswitcher-ondemand-keybinding", () => {
      this._keyboard_shortcut_button.keybinding = timeSettings.get_strv("nightthemeswitcher-ondemand-keybinding")[0];
    });
    this._keyboard_shortcut_button.connect("notify::keybinding", () => {
      timeSettings.set_strv("nightthemeswitcher-ondemand-keybinding", [this._keyboard_shortcut_button.keybinding]);
    });
    this._keyboard_shortcut_button.keybinding = timeSettings.get_strv("nightthemeswitcher-ondemand-keybinding")[0];
  }
}

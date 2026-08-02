// SPDX-FileCopyrightText: Night Theme Switcher Contributors
// SPDX-License-Identifier: GPL-3.0-or-later

import Gio from "gi://Gio";

import * as debug from "../debug.js";

import { ColorScheme } from "../enums/ColorScheme.js";
import { Time } from "../enums/Time.js";

import { Switcher } from "./Switcher.js";

/**
 * The Color Scheme Switcher changes the system color scheme according to the time.
 */
export class ColorSchemeSwitcher extends Switcher {
  #interfaceSettings;
  #timer;

  #settingsConnections = [];

  /**
   * @param {object} params Params object.
   * @param {import("./Timer.js").Timer} params.timer Timer to listen to.
   */
  constructor({ timer }) {
    super({
      name: "Color Scheme",
      timer,
      callback: (time) => this.#onTimeChanged(time),
    });
    this.#timer = timer;
    this.#interfaceSettings = new Gio.Settings({ schema: "org.gnome.desktop.interface" });
  }

  enable() {
    super.enable();
    this.#connectSettings();
  }

  disable() {
    super.disable();
    this.#disconnectSettings();
  }

  #connectSettings() {
    debug.message("Connecting Color Scheme Switcher to settings...");
    this.#settingsConnections.push({
      settings: this.#interfaceSettings,
      id: this.#interfaceSettings.connect("changed::color-scheme", this.#onSystemColorSchemeChanged.bind(this)),
    });
  }

  #disconnectSettings() {
    this.#settingsConnections.forEach(({ settings, id }) => settings.disconnect(id));
    this.#settingsConnections = [];
    debug.message("Disconnected Color Scheme Switcher from settings.");
  }

  #onTimeChanged(time) {
    const colorScheme = time === Time.NIGHT ? ColorScheme.PREFER_DARK : ColorScheme.DEFAULT;
    this.#interfaceSettings.set_string("color-scheme", colorScheme);
  }

  #onSystemColorSchemeChanged() {
    const systemColorScheme = this.#interfaceSettings.get_string("color-scheme");
    const time = systemColorScheme === ColorScheme.PREFER_DARK ? Time.NIGHT : Time.DAY;
    debug.message(`System color scheme changed to ${systemColorScheme}, manually setting time to ${time}.`);
    this.#timer.manuallyOverrideTime(time);
  }
}

// SPDX-FileCopyrightText: Night Theme Switcher Contributors
// SPDX-License-Identifier: GPL-3.0-or-later

import Gio from "gi://Gio";

import * as debug from "../debug.js";

import { Time } from "../enums/Time.js";

import { Switcher } from "./Switcher.js";

/**
 * The Accent Color Switcher changes the system accent color according to the time.
 */
export class AccentColorSwitcher extends Switcher {
  #settings;
  #interfaceSettings;
  #timer;

  #settingsConnections = [];

  /**
   * @param {object} params Params object.
   * @param {import("./Timer.js").Timer} params.timer Timer to listen to.
   */
  constructor({ timer }) {
    const settings = NTS.getSettings(`${NTS.metadata["settings-schema"]}.accent-color`);
    super({
      name: "Accent Color",
      timer,
      settings,
      callback: (time) => this.#onTimeChanged(time),
    });
    this.#timer = timer;
    this.#settings = settings;
    this.#interfaceSettings = new Gio.Settings({ schema: "org.gnome.desktop.interface" });
    this.#initSettings();
  }

  enable() {
    super.enable();
    this.#connectSettings();
  }

  disable() {
    super.disable();
    this.#disconnectSettings();
  }

  #initSettings() {
    if (this.#settings.get_string(Time.DAY) === "unset")
      this.#settings.set_string(Time.DAY, this.#interfaceSettings.get_string("accent-color"));
    if (this.#settings.get_string(Time.NIGHT) === "unset")
      this.#settings.set_string(Time.NIGHT, this.#interfaceSettings.get_string("accent-color"));
  }

  #connectSettings() {
    debug.message("Connecting Accent Color Switcher to settings...");
    this.#settingsConnections.push({
      settings: this.#settings,
      id: this.#settings.connect("changed::day", this.#onAccentColorChanged.bind(this)),
    });
    this.#settingsConnections.push({
      settings: this.#settings,
      id: this.#settings.connect("changed::night", this.#onAccentColorChanged.bind(this)),
    });
    this.#settingsConnections.push({
      settings: this.#interfaceSettings,
      id: this.#interfaceSettings.connect("changed::accent-color", this.#onSystemAccentColorChanged.bind(this)),
    });
  }

  #disconnectSettings() {
    this.#settingsConnections.forEach(({ settings, id }) => settings.disconnect(id));
    this.#settingsConnections = [];
    debug.message("Disconnected Accent Color Switcher from settings.");
  }

  #onTimeChanged(time) {
    const accentColor = time === Time.NIGHT ? this.#settings.get_string("night") : this.#settings.get_string("day");
    this.#interfaceSettings.set_string("accent-color", accentColor);
  }

  #onAccentColorChanged(_settings, time) {
    const accentColor = this.#settings.get_string(time);
    debug.message(`${time} accent color changed to ${accentColor}.`);
    if (time === this.#timer.time) this.#interfaceSettings.set_string("accent-color", accentColor);
  }

  #onSystemAccentColorChanged() {
    const accentColor = this.#interfaceSettings.get_string("accent-color");
    const time = this.#timer.time;
    if (accentColor === this.#settings.get_string(time)) return;
    debug.message(`System accent colot changed to ${accentColor}, applying it to ${time}.`);
    this.#settings.set_string(time, accentColor);
  }
}

// SPDX-FileCopyrightText: Night Theme Switcher Contributors
// SPDX-License-Identifier: GPL-3.0-or-later

"use strict";

import Gdk from "gi://Gdk";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import GObject from "gi://GObject";
import Gtk from "gi://Gtk";

import { ExtensionPreferences } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";

import { migrate } from "./migrations.js";

export default class NightThemeSwitcherPreferences extends ExtensionPreferences {
  /**
   * Fill the PreferencesWindow.
   * @param {import("gi://Adw").default.PreferencesWindow} window The PreferencesWindow to fill.
   */
  async fillPreferencesWindow(window) {
    // Migrate from a previous version
    migrate(this);

    // Load resources
    const resource = Gio.Resource.load(GLib.build_filenamev([this.path, "resources", "preferences.gresource"]));
    Gio.resources_register(resource);

    // Load stylesheet
    const provider = new Gtk.CssProvider();
    provider.load_from_resource("/org/gnome/Shell/Extensions/nightthemeswitcher/preferences/style.css");
    Gtk.StyleContext.add_provider_for_display(
      Gdk.Display.get_default(),
      provider,
      Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION,
    );

    // Load icons
    const iconTheme = Gtk.IconTheme.get_for_display(Gdk.Display.get_default());
    iconTheme.add_resource_path("/org/gnome/Shell/Extensions/nightthemeswitcher/preferences/icons");

    // Set window properties
    window.set_default_size(500, 630);

    // Dynamically import all classes
    const { AppearanceChooser } = await import("./preferences/AppearanceChooser.js");
    const { AppearancePage } = await import("./preferences/AppearancePage.js");
    const { AppearancePreview } = await import("./preferences/AppearancePreview.js");
    const { BackgroundButton } = await import("./preferences/BackgroundButton.js");
    const { ColorChooser } = await import("./preferences/ColorChooser.js");
    const { CommandsEditor } = await import("./preferences/CommandsEditor.js");
    const { CommandsPage } = await import("./preferences/CommandsPage.js");
    const { ContributePage } = await import("./preferences/ContributePage.js");
    const { ShortcutButton } = await import("./preferences/ShortcutButton.js");
    const { TimeChooser } = await import("./preferences/TimeChooser.js");
    const { TweaksPage } = await import("./preferences/TweaksPage.js");

    // Make sure all GObjects are registered
    GObject.type_ensure(AppearanceChooser);
    GObject.type_ensure(AppearancePage);
    GObject.type_ensure(AppearancePreview);
    GObject.type_ensure(BackgroundButton);
    GObject.type_ensure(ColorChooser);
    GObject.type_ensure(CommandsEditor);
    GObject.type_ensure(CommandsPage);
    GObject.type_ensure(ContributePage);
    GObject.type_ensure(ShortcutButton);
    GObject.type_ensure(TimeChooser);
    GObject.type_ensure(TweaksPage);

    // Add all pages
    [
      new AppearancePage({
        accentColorSettings: this.getSettings(`${this.metadata["settings-schema"]}.accent-color`),
      }),
      new CommandsPage({ commandsSettings: this.getSettings(`${this.metadata["settings-schema"]}.commands`) }),
      new TweaksPage({
        locationSettings: this.getSettings(`${this.metadata["settings-schema"]}.location`),
        timeSettings: this.getSettings(`${this.metadata["settings-schema"]}.time`),
      }),
      new ContributePage(),
    ].forEach((page) => window.add(page));
  }
}

// SPDX-FileCopyrightText: Night Theme Switcher Contributors
// SPDX-License-Identifier: GPL-3.0-or-later

import GObject from "gi://GObject";
import Gtk from "gi://Gtk";

export class AppearanceChooser extends Gtk.Widget {
  static {
    GObject.registerClass(
      {
        GTypeName: "AppearanceChooser",
        Template: "resource:///org/gnome/Shell/Extensions/nightthemeswitcher/preferences/ui/AppearanceChooser.ui",
        Properties: {
          "accent-color": GObject.ParamSpec.string(
            "accent-color",
            "Accent color",
            "Accent color",
            GObject.ParamFlags.READWRITE,
            null,
          ),
          "background-uri": GObject.ParamSpec.string(
            "background-uri",
            "Background URI",
            "URI to the background file",
            GObject.ParamFlags.READWRITE,
            null,
          ),
          "color-scheme": GObject.ParamSpec.string(
            "color-scheme",
            "Color scheme",
            "Color scheme",
            GObject.ParamFlags.READWRITE,
            null,
          ),
        },
      },
      this,
    );
  }
}

// SPDX-FileCopyrightText: Night Theme Switcher Contributors
// SPDX-License-Identifier: GPL-3.0-or-later

import Adw from "gi://Adw";
import Gdk from "gi://Gdk";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import Gly from "gi://Gly";
import GObject from "gi://GObject";
import Gtk from "gi://Gtk";

import { gettext as _ } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";

Gio._promisify(Gtk.FileDialog.prototype, "open", "open_finish");

export class BackgroundButton extends Gtk.Button {
  static {
    GObject.registerClass(
      {
        GTypeName: "BackgroundButton",
        Template: "resource:///org/gnome/Shell/Extensions/nightthemeswitcher/preferences/ui/BackgroundButton.ui",
        InternalChildren: ["file_dialog"],
        Properties: {
          uri: GObject.ParamSpec.string("uri", "URI", "URI to the background file", GObject.ParamFlags.READWRITE, null),
        },
      },
      this,
    );
  }

  constructor({ ...params } = {}) {
    super(params);
    this.#setupDropTarget();
    this.#setupFileDialog();
  }

  #setupDropTarget() {
    const dropTarget = Gtk.DropTarget.new(Gio.File.$gtype, Gdk.DragAction.COPY);
    dropTarget.connect("drop", (_target, file, _x, _y) => {
      const contentType = Gio.content_type_guess(file.get_basename(), null)[0];
      if (this.#isContentTypeSupported(contentType)) {
        this.uri = file.get_uri();
        return true;
      } else {
        if (this.root instanceof Adw.PreferencesWindow) {
          this.root.add_toast(
            new Adw.Toast({
              title: _("This image format is not supported."),
              timeout: 10,
            }),
          );
        }
        return false;
      }
    });
    this.add_controller(dropTarget);
  }

  #setupFileDialog() {
    const filter = new Gtk.FileFilter();
    filter.set_name(_("Image files"));
    this.#getSupportedContentTypes().forEach((type) => filter.add_mime_type(type));
    this._file_dialog.filters = Gio.ListStore.new(Gtk.FileFilter);
    this._file_dialog.filters.append(filter);
  }

  #getSupportedContentTypes() {
    return Gly.Loader.get_mime_types().concat("application/xml");
  }

  #isContentTypeSupported(contentType) {
    for (const supportedContentType of this.#getSupportedContentTypes()) {
      if (Gio.content_type_equals(contentType, supportedContentType)) return true;
    }
    return false;
  }

  vfunc_mnemonic_activate() {
    this.#setURIFromFileDialog();
  }

  onClicked(_button) {
    this.#setURIFromFileDialog();
  }

  async #setURIFromFileDialog() {
    try {
      this._file_dialog.initial_folder = Gio.File.new_for_uri(this.uri).get_parent();
      const file = await this._file_dialog.open(this.get_root(), null);
      this.uri = file.get_uri();
    } catch {}
  }

  _getBackgroundFileName(_widget, uri) {
    return uri ? GLib.filename_display_basename(uri) : "";
  }
}

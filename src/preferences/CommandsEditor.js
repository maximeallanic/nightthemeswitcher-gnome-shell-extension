// SPDX-FileCopyrightText: Night Theme Switcher Contributors
// SPDX-License-Identifier: GPL-3.0-or-later

import Adw from "gi://Adw";
import GObject from "gi://GObject";
import Gtk from "gi://Gtk";
import Pango from "gi://Pango";

import { gettext as _ } from "resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js";

export class CommandsEditor extends Adw.PreferencesGroup {
  #commands = new Gtk.StringList();

  static {
    GObject.registerClass(
      {
        GTypeName: "CommandsEditor",
        Template: "resource:///org/gnome/Shell/Extensions/nightthemeswitcher/preferences/ui/CommandsEditor.ui",
        Properties: {
          commands: GObject.ParamSpec.jsobject(
            "commands",
            "Commands",
            "Array of commands",
            GObject.ParamFlags.READWRITE,
          ),
        },
      },
      this,
    );
  }

  constructor({ ...params } = {}) {
    super(params);
    this.bind_model(this.#commands, (item) => this.#createCommandEntryRow(item));
  }

  get commands() {
    const commands = [];
    for (let i = 0; i < this.#commands.get_n_items(); i++) {
      const command = this.#commands.get_string(i);
      if (command) commands.push(command);
    }
    return commands;
  }

  set commands(commands) {
    this.#commands.splice(0, this.#commands.get_n_items(), commands);
    this.notify("commands");
  }

  /**
   * Create an entry row from the given string object.
   * @param {Gtk.StringObject} strObject The string object.
   * @returns {Adw.EntryRow} The created entry row.
   */
  #createCommandEntryRow(strObject) {
    const findItemPositionInCommands = () => {
      let position = -1;
      for (let i = 0; i < this.#commands.get_n_items(); i++) {
        const listItem = this.#commands.get_item(i);
        if (listItem === strObject) {
          position = i;
          break;
        }
      }
      return position;
    };

    const attrList = Pango.AttrList.new();
    attrList.insert(Pango.attr_family_new("monospace"));

    const entryRow = new Adw.EntryRow({
      title: _("Command"),
      text: strObject.string,
      showApplyButton: true,
      inputHints: Gtk.InputHints.NO_SPELLCHECK,
      inputPurpose: Gtk.InputPurpose.TERMINAL,
      attributes: attrList,
    });
    entryRow.connect("apply", () => {
      const position = findItemPositionInCommands(strObject);
      if (position === -1) return;
      this.#commands.splice(position, 1, [entryRow.text]);
      this.notify("commands");
    });

    const removeButton = new Gtk.Button({
      tooltipText: _("Remove command"),
      iconName: "nightthemeswitcher-trash-symbolic",
      valign: Gtk.Align.CENTER,
      cssClasses: ["circular", "flat"],
    });
    removeButton.connect("clicked", () => {
      const position = findItemPositionInCommands(strObject);
      if (position === -1) return;
      this.#commands.remove(position);
      this.notify("commands");
    });

    entryRow.add_suffix(removeButton);

    return entryRow;
  }

  onAddButtonClicked() {
    this.#commands.append("");
  }
}

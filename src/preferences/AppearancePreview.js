// SPDX-FileCopyrightText: Night Theme Switcher Contributors
// SPDX-License-Identifier: GPL-3.0-or-later

import Gdk from "gi://Gdk";
import Gio from "gi://Gio";
import Gly from "gi://Gly";
import GnomeBG from "gi://GnomeBG";
import GObject from "gi://GObject";
import Graphene from "gi://Graphene";
import Gsk from "gi://Gsk";
import Gtk from "gi://Gtk";
import { AccentColor } from "../enums/AccentColor.js";
import { ColorScheme } from "../enums/ColorScheme.js";

Gio._promisify(Gly.Loader.prototype, "load_async", "load_finish");
Gio._promisify(Gly.Image.prototype, "next_frame_async", "next_frame_finish");
Gio._promisify(GnomeBG.BGSlideShow.prototype, "load_async", "load_finish");

const PREVIEW_HEIGHT = 200;

const PANEL_HEIGHT = 15;

const WINDOW_WIDTH = 160;
const WINDOW_HEIGHT = 120;

const BUTTON_WIDTH = 60;
const BUTTON_HEIGHT = 20;

export class AppearancePreview extends Gtk.Widget {
  /** @type {?Gdk.Texture} */
  #backgroundTexture = null;
  /** @type {Gdk.Texture} */
  #windowDarkTexture;
  /** @type {Gdk.Texture} */
  #windowLightTexture;

  /** @type {?AccentColor} */
  #accentColor = null;
  /** @type {?string} */
  #backgroundUri = null;
  /** @type {?ColorScheme} */
  #colorScheme = null;

  static {
    GObject.registerClass(
      {
        GTypeName: "AppearancePreview",
        CssName: "appearance-preview",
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

  constructor({ ...params } = {}) {
    super(params);

    this.#windowDarkTexture = Gdk.Texture.new_from_resource(
      "/org/gnome/Shell/Extensions/nightthemeswitcher/preferences/assets/preview-window-dark.svg",
    );
    this.#windowLightTexture = Gdk.Texture.new_from_resource(
      "/org/gnome/Shell/Extensions/nightthemeswitcher/preferences/assets/preview-window-light.svg",
    );
  }

  get accentColor() {
    return this.#accentColor;
  }

  set accentColor(color) {
    if (!color || color === this.#accentColor || !Object.values(AccentColor).includes(color)) return;
    this.#accentColor = color;
    this.notify("accent-color");
    this.queue_draw();
  }

  get backgroundUri() {
    return this.#backgroundUri;
  }

  set backgroundUri(uri) {
    if (!uri || uri === this.#backgroundUri) return;
    this.#backgroundUri = uri;
    this.notify("background-uri");
    this.#updateBackgroundTexture();
  }

  get colorScheme() {
    return this.#colorScheme;
  }

  set colorScheme(scheme) {
    if (!scheme || scheme === this.#colorScheme || !Object.values(ColorScheme).includes(scheme)) return;
    this.#colorScheme = scheme;
    this.notify("color-scheme");
    this.queue_draw();
  }

  /**
   * @param {Gtk.Orientation} _orientation The orientation to measure.
   * @param {number} _for_size Size for the opposite of orientation.
   * @returns {[number, number, number, number]} Minimum size, natural size, minimum baseline, natural baseline.
   */
  vfunc_measure(_orientation, _for_size) {
    return [PREVIEW_HEIGHT, PREVIEW_HEIGHT, -1, -1];
  }

  /**
   * @param {Gtk.Snapshot} snapshot The snapshot to populate.
   */
  vfunc_snapshot(snapshot) {
    const previewWidth = this.get_width();
    const previewHeight = this.get_height();

    snapshot.push_fill(buildGskRoundedRectanglePath(previewWidth, previewHeight, 12), Gsk.FillRule.WINDING);

    this.#snapshotBackground(snapshot, previewWidth, previewHeight);
    this.#snapshotWindows(snapshot, previewWidth, previewHeight, this.colorScheme, this.accentColor);
    this.#snapshotPanel(snapshot, previewWidth, this.colorScheme);

    snapshot.pop();
  }

  async #updateBackgroundTexture() {
    try {
      const backgroundFile = Gio.File.new_for_uri(this.backgroundUri);

      const extractFirstImageOfSlideshow = async (file) => {
        const slideshow = GnomeBG.BGSlideShow.new(file.get_path());
        await slideshow.load_async(null);
        const imageFilePath = slideshow.get_slide(0, -1, -1)[4];
        return Gio.File.new_for_path(imageFilePath);
      };

      const contentType = Gio.content_type_guess(backgroundFile.get_basename(), null)[0];
      const imageFile = Gio.content_type_equals(contentType, "application/xml")
        ? await extractFirstImageOfSlideshow(backgroundFile)
        : backgroundFile;

      const loader = new Gly.Loader({ file: imageFile });
      const image = await loader.load_async(null);
      const frame = await image.next_frame_async(null);

      this.#backgroundTexture = Gdk.MemoryTexture.new(
        frame.get_width(),
        frame.get_height(),
        frame.get_memory_format(),
        frame.get_buf_bytes(),
        frame.get_stride(),
      );
    } catch (e) {
      console.error(e);
    }
    this.queue_draw();
  }

  /**
   * @param {Gtk.Snapshot} snapshot The snapshot to populate.
   * @param {number} width The width to populate.
   * @param {number} height The height to populate.
   */
  #snapshotBackground(snapshot, width, height) {
    const ratio = width / height;
    if (!this.#backgroundTexture) {
      snapshot.append_color(
        new Gdk.RGBA({ red: 0.08, green: 0.235, blue: 0.533, alpha: 1 }),
        new Graphene.Rect({ origin: new Graphene.Point({ x: 0, y: 0 }), size: { width, height } }),
      );
      return;
    }

    let backgroundSnapshotWidth, backgroundSnapshotHeight;
    const backgroundRatio = this.#backgroundTexture.get_intrinsic_aspect_ratio();

    if (backgroundRatio > ratio) {
      backgroundSnapshotWidth = height;
      backgroundSnapshotHeight = height / backgroundRatio;
    } else {
      backgroundSnapshotWidth = width * backgroundRatio;
      backgroundSnapshotHeight = width;
    }

    const x = (width - backgroundSnapshotWidth) / 2;
    const y = (height - backgroundSnapshotHeight) / 2;

    snapshot.save();
    snapshot.translate(new Graphene.Point({ x, y }));
    this.#backgroundTexture.snapshot(snapshot, backgroundSnapshotWidth, backgroundSnapshotHeight);
    snapshot.restore();
  }

  /**
   * @param {Gtk.Snapshot} snapshot The snapshot to populate.
   * @param {number} width The width to populate.
   * @param {number} height The height to populate.
   * @param {ColorScheme} colorScheme The color scheme to render.
   * @param {AccentColor} accentColor The accent color to render.
   */
  #snapshotWindows(snapshot, width, height, colorScheme, accentColor) {
    const usableHeight = height - PANEL_HEIGHT;

    const backgroundWindowX = Math.ceil(width / 2 - WINDOW_WIDTH + WINDOW_WIDTH / 2 - width / 16);
    const backgroundWindowY = Math.ceil(
      usableHeight / 2 - WINDOW_HEIGHT + WINDOW_HEIGHT / 2 - usableHeight / 16 + PANEL_HEIGHT,
    );
    const foregroundWindowX = Math.ceil(width / 2 - WINDOW_WIDTH / 2 + width / 16);
    const foregroundWindowY = Math.ceil(usableHeight / 2 - WINDOW_HEIGHT / 2 + usableHeight / 16 + PANEL_HEIGHT);

    switch (colorScheme) {
      case ColorScheme.DEFAULT:
        this.#snapshotWindow(snapshot, backgroundWindowX, backgroundWindowY, ColorScheme.PREFER_DARK);
        this.#snapshotWindow(snapshot, foregroundWindowX, foregroundWindowY, ColorScheme.PREFER_LIGHT);
        break;
      case ColorScheme.PREFER_DARK:
        this.#snapshotWindow(snapshot, backgroundWindowX, backgroundWindowY, ColorScheme.PREFER_DARK);
        this.#snapshotWindow(snapshot, foregroundWindowX, foregroundWindowY, ColorScheme.PREFER_DARK);
        break;
      case ColorScheme.PREFER_LIGHT:
        this.#snapshotWindow(snapshot, backgroundWindowX, backgroundWindowY, ColorScheme.PREFER_LIGHT);
        this.#snapshotWindow(snapshot, foregroundWindowX, foregroundWindowY, ColorScheme.PREFER_LIGHT);
        break;
    }

    const buttonX = foregroundWindowX + WINDOW_WIDTH - BUTTON_WIDTH - 20;
    const buttonY = foregroundWindowY + WINDOW_HEIGHT - BUTTON_HEIGHT - 20;

    this.#snapshotButton(snapshot, buttonX, buttonY, accentColor);
  }

  /**
   * @param {Gtk.Snapshot} snapshot The snapshot to populate.
   * @param {number} x The X position at which to populate.
   * @param {number} y The Y position at which to populate.
   * @param {ColorScheme} colorScheme The color scheme to render.
   */
  #snapshotWindow(snapshot, x, y, colorScheme) {
    const texture = colorScheme === ColorScheme.PREFER_DARK ? this.#windowDarkTexture : this.#windowLightTexture;
    snapshot.save();
    snapshot.translate(new Graphene.Point({ x, y }));
    texture.snapshot(snapshot, WINDOW_WIDTH, WINDOW_HEIGHT);
    snapshot.restore();
  }

  /**
   * @param {Gtk.Snapshot} snapshot The snapshot to populate.
   * @param {number} x The X position at which to populate.
   * @param {number} y The Y position at which to populate.
   * @param {AccentColor} accentColor The accent color to render.
   */
  #snapshotButton(snapshot, x, y, accentColor) {
    let color;
    switch (accentColor) {
      case AccentColor.BLUE:
        color = new Gdk.RGBA({ red: 0.208, green: 0.518, blue: 0.894, alpha: 1 });
        break;
      case AccentColor.GREEN:
        color = new Gdk.RGBA({ red: 0.227, green: 0.58, blue: 0.29, alpha: 1 });
        break;
      case AccentColor.ORANGE:
        color = new Gdk.RGBA({ red: 0.929, green: 0.357, blue: 0, alpha: 1 });
        break;
      case AccentColor.PINK:
        color = new Gdk.RGBA({ red: 0.835, green: 0.38, blue: 0.6, alpha: 1 });
        break;
      case AccentColor.PURPLE:
        color = new Gdk.RGBA({ red: 0.569, green: 0.255, blue: 0.675, alpha: 1 });
        break;
      case AccentColor.RED:
        color = new Gdk.RGBA({ red: 0.902, green: 0.176, blue: 0.259, alpha: 1 });
        break;
      case AccentColor.SLATE:
        color = new Gdk.RGBA({ red: 0.435, green: 0.514, blue: 0.588, alpha: 1 });
        break;
      case AccentColor.TEAL:
        color = new Gdk.RGBA({ red: 0.129, green: 0.565, blue: 0.643, alpha: 1 });
        break;
      case AccentColor.YELLOW:
        color = new Gdk.RGBA({ red: 0.784, green: 0.533, blue: 0, alpha: 1 });
        break;
    }
    if (!color) return;
    snapshot.save();
    snapshot.translate(new Graphene.Point({ x, y }));
    snapshot.append_fill(buildGskRoundedRectanglePath(BUTTON_WIDTH, BUTTON_HEIGHT, 3), Gsk.FillRule.WINDING, color);
    snapshot.restore();
  }

  /**
   * @param {Gtk.Snapshot} snapshot The snapshot to populate.
   * @param {number} width The width to populate.
   * @param {ColorScheme} colorScheme The color scheme to render.
   */
  #snapshotPanel(snapshot, width, colorScheme) {
    const backgroundColor =
      colorScheme === ColorScheme.PREFER_LIGHT
        ? new Gdk.RGBA({ red: 0.98, green: 0.98, blue: 0.984, alpha: 1 })
        : new Gdk.RGBA({ red: 0, green: 0, blue: 0, alpha: 1 });

    snapshot.append_color(
      backgroundColor,
      new Graphene.Rect({
        origin: new Graphene.Point({ x: 0, y: 0 }),
        size: new Graphene.Size({ width, height: PANEL_HEIGHT }),
      }),
    );
  }
}

/**
 * Build a rounded rectangle path until GJS supports `Gsk.RoundedRect`.
 * @param {number} width The width of the rectangle.
 * @param {number} height The height of the rectangle.
 * @param {number} radius The radius of the corners.
 * @returns {Gsk.Path} The path.
 */
function buildGskRoundedRectanglePath(width, height, radius) {
  const builder = new Gsk.PathBuilder();
  builder.add_circle(new Graphene.Point({ x: radius, y: radius }), radius);
  builder.add_circle(new Graphene.Point({ x: width - radius, y: radius }), radius);
  builder.add_circle(new Graphene.Point({ x: radius, y: height - radius }), radius);
  builder.add_circle(new Graphene.Point({ x: width - radius, y: height - radius }), radius);
  builder.add_rect(
    new Graphene.Rect({
      origin: new Graphene.Point({ x: radius, y: 0 }),
      size: new Graphene.Size({ width: width - 2 * radius, height }),
    }),
  );
  builder.add_rect(
    new Graphene.Rect({
      origin: new Graphene.Point({ x: 0, y: radius }),
      size: new Graphene.Size({ width, height: height - 2 * radius }),
    }),
  );
  return builder.to_path();
}

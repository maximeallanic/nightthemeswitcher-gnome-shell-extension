// SPDX-FileCopyrightText: Night Theme Switcher Contributors
// SPDX-License-Identifier: GPL-3.0-or-later

import Geoclue from "gi://Geoclue";
import Gio from "gi://Gio";
import GLib from "gi://GLib";
import GObject from "gi://GObject";
import Meta from "gi://Meta";
import Shell from "gi://Shell";

import { gettext as _ } from "resource:///org/gnome/shell/extensions/extension.js";
import { layoutManager, messageTray, wm } from "resource:///org/gnome/shell/ui/main.js";
import * as MessageTray from "resource:///org/gnome/shell/ui/messageTray.js";
import { getLoginManager } from "resource:///org/gnome/shell/misc/loginManager.js";

import * as debug from "../debug.js";

import { Time } from "../enums/Time.js";

/**
 * The Timer is responsible for signaling any time change to the other modules.
 *
 * They can connect to its 'time' property and query it for the current time.
 *
 * It will try to use the current location as a time source but will fall back
 * to a manual schedule if the location services are disabled or if the user
 * forced the manual schedule in the preferences.
 */
/** The longest the timer sleeps: a clock set by hand or by NTP is noticed within this many seconds. */
const MAX_SLEEP_SECONDS = 900;

export class Timer extends GObject.Object {
  #locationSettings;
  #timeSettings;
  #systemLocationSettings;
  /** @type {Time} */
  #time = Time.UNKNOWN;

  #cancellable = null;
  #previousKeybinding = null;
  #timeTimeoutId = null;
  #syncIdleId = null;
  #loginManager = null;
  #localtimeMonitor = null;
  #geoclue = null;
  #geoclueLocationConnectionId = null;
  #preventTimeChangeUntilIdentical = false;
  #suntimesTimeoutId = null;

  #settingsConnections = [];

  static {
    GObject.registerClass(
      {
        Properties: {
          time: GObject.ParamSpec.string("time", "Time", "Time", GObject.ParamFlags.READWRITE, Time.UNKNOWN),
        },
      },
      this,
    );
  }

  constructor() {
    super();
    this.#locationSettings = NTS.getSettings(`${NTS.metadata["settings-schema"]}.location`);
    this.#timeSettings = NTS.getSettings(`${NTS.metadata["settings-schema"]}.time`);
    this.#systemLocationSettings = new Gio.Settings({ schema: "org.gnome.system.location" });
  }

  enable() {
    debug.message("Enabling Timer...");
    this.#cancellable = new Gio.Cancellable();
    this.#connectSettings();
    this.#trackTime();
    if (this.#timeSettings.get_boolean("manual-schedule")) {
      debug.message("Using the manual schedule.");
    } else if (this.#locationSettings.get_boolean("manual-location")) {
      debug.message("Using the manual location.");
      this.#trackSuntimes();
    } else {
      debug.message("Using system location.");
      this.#trackLocation();
      this.#trackSuntimes();
    }
    this.#addKeybinding();
    this.time = this.#computeTime();
    debug.message("Timer enabled.");
  }

  disable() {
    debug.message("Disabling Timer...");
    this.#removeKeybinding();
    this.#untrackSuntimes();
    this.#untrackLocation();
    this.#untrackTime();
    this.#disconnectSettings();
    this.#cancellable.cancel();
    debug.message("Timer disabled.");
  }

  get time() {
    return this.#time;
  }

  set time(time) {
    if (this.#preventTimeChangeUntilIdentical && time === this.#time) this.#preventTimeChangeUntilIdentical = false;

    if (time === this.#time || !Object.values(Time).includes(time) || time === Time.UNKNOWN) return;

    if (this.#preventTimeChangeUntilIdentical) return;

    // The first time computed (at enable, from UNKNOWN) is not a change the user sees happen: it is the state the
    // session starts in, so it gets no screen transition.
    const isFirstTime = this.#time === Time.UNKNOWN;
    this.#time = time;
    debug.message(`Time changed to ${time}.`);

    const isMonitorFullscreen = layoutManager.monitors.some((monitor) => monitor.inFullscreen);
    if (!isFirstTime && (this.#timeSettings.get_boolean("fullscreen-transition") || !isMonitorFullscreen)) {
      try {
        layoutManager.screenTransition.run();
      } catch {}
    }

    this.notify("time");
  }

  manuallyOverrideTime(time) {
    debug.message(`Manually overriding time to ${time}…`);
    this.#preventTimeChangeUntilIdentical = false;
    this.time = time;
    this.#preventTimeChangeUntilIdentical = true;
  }

  #connectSettings() {
    debug.message("Connecting Timer to settings...");
    this.#settingsConnections.push({
      settings: this.#systemLocationSettings,
      id: this.#systemLocationSettings.connect("changed::enabled", this.#onSystemLocationStateChanged.bind(this)),
    });
    this.#settingsConnections.push({
      settings: this.#locationSettings,
      id: this.#locationSettings.connect("changed::manual-location", this.#onManualLocationStateChanged.bind(this)),
    });
    this.#settingsConnections.push({
      settings: this.#locationSettings,
      id: this.#locationSettings.connect("changed::latitude", this.#onLocationChanged.bind(this)),
    });
    this.#settingsConnections.push({
      settings: this.#locationSettings,
      id: this.#locationSettings.connect("changed::longitude", this.#onLocationChanged.bind(this)),
    });
    this.#settingsConnections.push({
      settings: this.#timeSettings,
      id: this.#timeSettings.connect("changed::manual-schedule", this.#onManualScheduleStateChanged.bind(this)),
    });
    this.#settingsConnections.push({
      settings: this.#timeSettings,
      id: this.#timeSettings.connect(
        "changed::nightthemeswitcher-ondemand-keybinding",
        this.#onOndemandKeybindingChanged.bind(this),
      ),
    });
    // Only listen to the offset setting when not using a manual schedule
    if (!this.#timeSettings.get_boolean("manual-schedule")) {
      this.#settingsConnections.push({
        settings: this.#timeSettings,
        id: this.#timeSettings.connect("changed::offset", this.#onOffsetChanged.bind(this)),
      });
    }
  }

  #disconnectSettings() {
    this.#settingsConnections.forEach(({ settings, id }) => settings.disconnect(id));
    this.#settingsConnections = [];
    debug.message("Disconnected Timer from settings.");
  }

  // The time of day only changes when the clock crosses the sunrise or the sunset, so one timer is armed for the next
  // of the two instead of recomputing every second. GLib timers run on the monotonic clock, which stops during a
  // suspend: the timer is therefore re-armed after a resume and when the sunrise, the sunset or the time zone
  // changes, and it never sleeps longer than MAX_SLEEP_SECONDS (a clock set by hand, a day with a DST change).
  #trackTime() {
    debug.message("Watching for time change...");
    this.#loginManager = getLoginManager();
    this.#loginManager.connectObject("prepare-for-sleep", (_manager, aboutToSuspend) => {
      if (!aboutToSuspend) this.#queueSync();
    }, this);
    try {
      this.#localtimeMonitor = Gio.File.new_for_path("/etc/localtime").monitor_file(Gio.FileMonitorFlags.NONE, null);
      this.#localtimeMonitor.connect("changed", () => this.#queueSync());
    } catch (e) {
      console.warn(`[${NTS.metadata.name}] Unable to watch the time zone: ${e.message}`);
    }
    this.#settingsConnections.push(
      {
        settings: this.#timeSettings,
        id: this.#timeSettings.connect("changed::sunrise", () => this.#queueSync()),
      },
      {
        settings: this.#timeSettings,
        id: this.#timeSettings.connect("changed::sunset", () => this.#queueSync()),
      },
    );
    this.#armTimer();
  }

  #untrackTime() {
    this.#loginManager?.disconnectObject(this);
    this.#loginManager = null;
    this.#localtimeMonitor?.cancel();
    this.#localtimeMonitor = null;
    if (this.#syncIdleId) {
      GLib.Source.remove(this.#syncIdleId);
      this.#syncIdleId = null;
    }
    this.#disarmTimer();
    debug.message("Stopped watching for time change.");
  }

  /** Recomputes the time once the current batch of changes is over (sunrise and sunset are written one after the other). */
  #queueSync() {
    if (this.#syncIdleId) return;
    this.#syncIdleId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
      this.#syncIdleId = null;
      this.time = this.#computeTime();
      this.#armTimer();
      return GLib.SOURCE_REMOVE;
    });
  }

  #armTimer() {
    this.#disarmTimer();
    const seconds = Math.min(this.#secondsToNextChange(), MAX_SLEEP_SECONDS);
    this.#timeTimeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.ceil(seconds * 1000) + 50, () => {
      this.#timeTimeoutId = null;
      this.time = this.#computeTime();
      this.#armTimer();
      return GLib.SOURCE_REMOVE;
    });
  }

  #disarmTimer() {
    if (this.#timeTimeoutId) {
      GLib.Source.remove(this.#timeTimeoutId);
      this.#timeTimeoutId = null;
    }
  }

  /** Seconds of wall-clock time until the clock next crosses the sunrise or the sunset (Infinity if they are equal). */
  #secondsToNextChange() {
    const sunrise = this.#timeSettings.get_double("sunrise");
    const sunset = this.#timeSettings.get_double("sunset");
    if (sunrise === sunset) return Infinity;
    const datetime = GLib.DateTime.new_now_local();
    const hour = datetime.get_hour() + datetime.get_minute() / 60 + datetime.get_second() / 3600;
    const untilNext = (boundary) => {
      const hours = (((boundary - hour) % 24) + 24) % 24;
      return hours > 0 ? hours : 24;
    };
    return Math.min(untilNext(sunrise), untilNext(sunset)) * 3600;
  }

  #trackLocation() {
    debug.message("Connecting to GeoClue...");
    Geoclue.Simple.new(
      "org.gnome.Shell",
      Geoclue.AccuracyLevel.CITY,
      this.#cancellable,
      this.#onGeoclueReady.bind(this),
    );
  }

  #untrackLocation() {
    debug.message("Disconnecting from GeoClue...");
    if (this.#geoclue && this.#geoclueLocationConnectionId) {
      this.#geoclue.disconnect(this.#geoclueLocationConnectionId);
      this.#geoclueLocationConnectionId = null;
      this.#geoclue = null;
    }
    debug.message("Disconnected from GeoClue.");
  }

  #trackSuntimes() {
    debug.message("Regularly updating sun times...");
    this.#suntimesTimeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 3600, () => {
      this.#updateSuntimes();
      return GLib.SOURCE_CONTINUE;
    });
  }

  #untrackSuntimes() {
    if (this.#suntimesTimeoutId) {
      GLib.Source.remove(this.#suntimesTimeoutId);
      this.#suntimesTimeoutId = null;
    }
    debug.message("Stopped regularly updating sun times.");
  }

  #addKeybinding() {
    this.#previousKeybinding = this.#timeSettings.get_strv("nightthemeswitcher-ondemand-keybinding")[0];
    if (!this.#timeSettings.get_strv("nightthemeswitcher-ondemand-keybinding")[0]) return;
    debug.message("Adding keybinding...");
    wm.addKeybinding(
      "nightthemeswitcher-ondemand-keybinding",
      this.#timeSettings,
      Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
      Shell.ActionMode.NORMAL | Shell.ActionMode.OVERVIEW,
      () => {
        const time = this.time === Time.NIGHT ? Time.DAY : Time.NIGHT;
        this.manuallyOverrideTime(time);
      },
    );
    debug.message("Added keybinding.");
  }

  #removeKeybinding() {
    if (this.#previousKeybinding) {
      debug.message("Removing keybinding...");
      wm.removeKeybinding("nightthemeswitcher-ondemand-keybinding");
      debug.message("Removed keybinding.");
    }
  }

  #onSystemLocationStateChanged() {
    this.disable();
    this.enable();
  }

  #onManualLocationStateChanged() {
    this.disable();
    this.enable();
  }

  #onLocationChanged() {
    this.#updateSuntimes();
  }

  #onManualScheduleStateChanged() {
    this.disable();
    this.enable();
  }

  #onOffsetChanged() {
    this.#updateSuntimes();
  }

  #onOndemandKeybindingChanged() {
    this.#removeKeybinding();
    this.#addKeybinding();
  }

  #onGeoclueReady(_geoclue, result) {
    try {
      this.#geoclue = Geoclue.Simple.new_finish(result);
      this.#geoclueLocationConnectionId = this.#geoclue.connect(
        "notify::location",
        this.#onGeoclueLocationChanged.bind(this),
      );
      debug.message("Connected to GeoClue.");
      this.#onGeoclueLocationChanged();
    } catch (e) {
      console.error(
        `[${NTS.metadata.name}] Unable to retrieve the location, using the manual schedule times instead.\n${e}`,
      );

      const source = new MessageTray.Source({
        title: NTS.metadata.name,
        icon: Gio.icon_new_for_string(
          GLib.build_filenamev([NTS.metadata.path, "icons", "nightthemeswitcher-symbolic.svg"]),
        ),
      });
      messageTray.add(source);

      const notification = new MessageTray.Notification({
        source,
        title: _("Error while getting your location"),
        body: _("A manual schedule will be used. You can edit it or manually set your location in the preferences."),
        "icon-name": "location-services-disabled-symbolic",
      });
      notification.addAction(_("Open Preferences"), () => NTS.openPreferences());

      notification.connect("activated", () => NTS.openPreferences());

      source.addNotification(notification);

      this.#timeSettings.set_boolean("manual-schedule", true);
    }
  }

  #onGeoclueLocationChanged(_geoclue, _location) {
    debug.message("Location has changed.");
    const { latitude, longitude } = this.#geoclue.get_location();
    debug.message(`Current location: (${latitude};${longitude})`);
    this.#locationSettings.set_double("latitude", latitude);
    this.#locationSettings.set_double("longitude", longitude);
  }

  #computeTime() {
    const sunrise = this.#timeSettings.get_double("sunrise");
    const sunset = this.#timeSettings.get_double("sunset");
    const datetime = GLib.DateTime.new_now_local();
    const hour = datetime.get_hour() + datetime.get_minute() / 60 + datetime.get_second() / 3600;

    // Regular schedule
    if (sunrise < sunset) return hour >= sunrise && hour < sunset ? Time.DAY : Time.NIGHT;
    // Sunset happens on the day after
    else if (sunrise > sunset) return hour >= sunrise || hour < sunset ? Time.DAY : Time.NIGHT;
    // Sunset and Sunrise times are identical; preserve current theme
    else return this.#time;
  }

  #updateSuntimes() {
    const latitude = this.#locationSettings.get_double("latitude");
    const longitude = this.#locationSettings.get_double("longitude");

    if (latitude < -90 && latitude > 90 && longitude < -180 && longitude > 180) return;

    debug.message("Updating sun times...");

    const rad = (degrees) => (degrees * Math.PI) / 180;
    const deg = (radians) => (radians * 180) / Math.PI;

    // Calculations from https://www.esrl.noaa.gov/gmd/grad/solcalc/calcdetails.html
    const dtNow = GLib.DateTime.new_now_local();
    const dtZero = GLib.DateTime.new_utc(1900, 1, 1, 0, 0, 0);

    const timeSpan = dtNow.difference(dtZero);

    const date = timeSpan / 1000 / 1000 / 60 / 60 / 24 + 2;
    const tzOffset = dtNow.get_utc_offset() / 1000 / 1000 / 60 / 60;

    const julianDay = date + 2415018.5 - tzOffset / 24;
    const julianCentury = (julianDay - 2451545) / 36525;
    const geomMeanLongSun = (280.46646 + julianCentury * (36000.76983 + julianCentury * 0.0003032)) % 360;
    const geomMeanAnomSun = 357.52911 + julianCentury * (35999.05029 - 0.0001537 * julianCentury);
    const eccentEarthOrbit = 0.016708634 - julianCentury * (0.000042037 + 0.0000001267 * julianCentury);
    const sunEqOfCtr =
      Math.sin(rad(geomMeanAnomSun)) * (1.914602 - julianCentury * (0.004817 + 0.000014 * julianCentury)) +
      Math.sin(rad(2 * geomMeanAnomSun)) * (0.019993 - 0.000101 * julianCentury) +
      Math.sin(rad(3 * geomMeanAnomSun)) * 0.000289;
    const sunTrueLong = geomMeanLongSun + sunEqOfCtr;
    const sunAppLong = sunTrueLong - 0.00569 - 0.00478 * Math.sin(rad(125.04 - 1934.136 * julianCentury));
    const meanObliqEcliptic =
      23 + (26 + (21.448 - julianCentury * (46.815 + julianCentury * (0.00059 - julianCentury * 0.001813))) / 60) / 60;
    const obliqCorr = meanObliqEcliptic + 0.00256 * Math.cos(rad(125.04 - 1934.136 * julianCentury));
    const sunDeclin = deg(Math.asin(Math.sin(rad(obliqCorr)) * Math.sin(rad(sunAppLong))));
    const varY = Math.tan(rad(obliqCorr / 2)) * Math.tan(rad(obliqCorr / 2));
    const eqOfTime =
      4 *
      deg(
        varY * Math.sin(2 * rad(geomMeanLongSun)) -
          2 * eccentEarthOrbit * Math.sin(rad(geomMeanAnomSun)) +
          4 * eccentEarthOrbit * varY * Math.sin(rad(geomMeanAnomSun)) * Math.cos(2 * rad(geomMeanLongSun)) -
          0.5 * varY * varY * Math.sin(4 * rad(geomMeanLongSun)) -
          1.25 * eccentEarthOrbit * eccentEarthOrbit * Math.sin(2 * rad(geomMeanAnomSun)),
      );
    const haSunrise = deg(
      Math.acos(
        Math.cos(rad(90.833)) / (Math.cos(rad(latitude)) * Math.cos(rad(sunDeclin))) -
          Math.tan(rad(latitude)) * Math.tan(rad(sunDeclin)),
      ),
    );
    const solarNoon = (720 - 4 * longitude - eqOfTime + tzOffset * 60) / 1440;

    const timeSunrise = solarNoon - (haSunrise * 4) / 1440;
    const timeSunset = solarNoon + (haSunrise * 4) / 1440;

    const modulo = (n, m) => ((n % m) + m) % m;

    const offset = this.#timeSettings.get_double("offset");
    const sunrise = modulo(timeSunrise * 24 + offset, 24);
    const sunset = modulo(timeSunset * 24 - offset, 24);

    this.#timeSettings.set_double("sunrise", sunrise);
    this.#timeSettings.set_double("sunset", sunset);

    debug.message(`New sun times: (sunrise: ${sunrise}; sunset: ${sunset})`);
  }
}
